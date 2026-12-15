/**
 * Stack de frontend (`FrontendStack`): bucket S3 privado con OAC, CloudFront (SPA + proxy
 * `/api` y `/api/*`), headers de seguridad HTTP y AWS WAFv2 opcional.
 * Depende de `ApiStack` (`restApi`) y exporta `webBucket`, `distribution` y sus CfnOutputs.
 */
import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import type * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as wafv2 from 'aws-cdk-lib/aws-wafv2';
import type { Construct } from 'constructs';
import type { StageConfig } from './config';

/** Propiedades de entrada para `FrontendStack`. */
export interface FrontendStackProps extends StackProps {
  config: StageConfig;
  restApi: apigateway.RestApi;
}

/** Provisiona el hosting privado en S3, distribución CloudFront con OAC y protección WAFv2 opcional. */
export class FrontendStack extends Stack {
  public readonly webBucket: s3.Bucket;
  public readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: FrontendStackProps) {
    super(scope, id, props);
    const { config, restApi } = props;

    // Bucket S3 privado (sin website hosting público): servido estrictamente vía CloudFront OAC
    this.webBucket = new s3.Bucket(this, 'FrontendBucket', {
      bucketName: `${config.projectName}-web-${config.stage}-${this.account}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: config.removalPolicy,
      autoDeleteObjects: config.stage === 'dev',
    });

    // WAFv2 opcional (alcance CLOUDFRONT en us-east-1) controlado por enableWaf para cuidar la Capa Gratuita
    let webAcl: wafv2.CfnWebACL | undefined;
    if (config.enableWaf) {
      webAcl = new wafv2.CfnWebACL(this, 'CloudFrontWebAcl', {
        name: `${config.projectName}-waf-${config.stage}`,
        scope: 'CLOUDFRONT',
        defaultAction: { allow: {} },
        visibilityConfig: {
          cloudWatchMetricsEnabled: true,
          metricName: `${config.projectName}Waf${config.stage}`,
          sampledRequestsEnabled: true,
        },
        rules: [
          {
            name: 'RateLimitPerIp',
            priority: 1,
            action: { block: {} },
            statement: {
              rateBasedStatement: {
                limit: 500,
                aggregateKeyType: 'IP',
              },
            },
            visibilityConfig: {
              cloudWatchMetricsEnabled: true,
              metricName: `${config.projectName}RateLimit${config.stage}`,
              sampledRequestsEnabled: true,
            },
          },
          {
            name: 'AWSManagedRulesCommonRuleSet',
            priority: 2,
            overrideAction: { none: {} },
            statement: {
              managedRuleGroupStatement: {
                vendorName: 'AWS',
                name: 'AWSManagedRulesCommonRuleSet',
              },
            },
            visibilityConfig: {
              cloudWatchMetricsEnabled: true,
              metricName: `${config.projectName}CommonRules${config.stage}`,
              sampledRequestsEnabled: true,
            },
          },
          {
            name: 'AWSManagedRulesSQLiRuleSet',
            priority: 3,
            overrideAction: { none: {} },
            statement: {
              managedRuleGroupStatement: {
                vendorName: 'AWS',
                name: 'AWSManagedRulesSQLiRuleSet',
              },
            },
            visibilityConfig: {
              cloudWatchMetricsEnabled: true,
              metricName: `${config.projectName}SqliRules${config.stage}`,
              sampledRequestsEnabled: true,
            },
          },
        ],
      });
    }

    // Reescritura SPA acotada SOLO al origen S3 para no sobreescribir errores 4XX/5XX reales de /api/*
    const spaRewriteFunction = new cloudfront.Function(this, 'SpaRewriteFunction', {
      functionName: `${config.projectName}-spa-rewrite-${config.stage}`,
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  if (!uri.includes('.')) {
    request.uri = '/index.html';
  }
  return request;
}
      `.trim()),
    });

    // Encabezados de seguridad HTTP en CloudFront (HSTS, X-Frame-Options, Referrer-Policy y CSP)
    const securityHeadersPolicy = new cloudfront.ResponseHeadersPolicy(this, 'SecurityHeadersPolicy', {
      responseHeadersPolicyName: `${config.projectName}-sec-headers-${config.stage}`,
      securityHeadersBehavior: {
        contentTypeOptions: { override: true },
        frameOptions: {
          frameOption: cloudfront.HeadersFrameOption.DENY,
          override: true,
        },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
        strictTransportSecurity: {
          accessControlMaxAge: Duration.days(365),
          includeSubdomains: true,
          preload: true,
          override: true,
        },
        contentSecurityPolicy: {
          contentSecurityPolicy: [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' https://fonts.gstatic.com",
            "img-src 'self' data: blob: https://*.s3.amazonaws.com https://*.s3.us-east-1.amazonaws.com",
            `connect-src 'self' https://cognito-idp.${this.region}.amazonaws.com https://*.execute-api.${this.region}.amazonaws.com https://*.s3.amazonaws.com https://*.s3.${this.region}.amazonaws.com`,
            "frame-ancestors 'none'",
          ].join('; '),
          override: true,
        },
      },
    });

    // Origen HTTPS de API Gateway para behaviors /api y /api/* (sin caché y reenviando headers salvo Host)
    const apiOriginDomain = `${restApi.restApiId}.execute-api.${this.region}.amazonaws.com`;
    const apiOrigin = new origins.HttpOrigin(apiOriginDomain, {
      protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
    });
    const apiBehavior: cloudfront.BehaviorOptions = {
      origin: apiOrigin,
      allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
      originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
    };

    // Dominio personalizado opcional con certificado ACM (us-east-1) y TLS 1.2+
    const optionalCustomDomainProps =
      config.customDomainName && config.acmCertificateArn
        ? {
            domainNames: [config.customDomainName],
            certificate: acm.Certificate.fromCertificateArn(this, 'CustomCert', config.acmCertificateArn),
            minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
          }
        : {};

    // Distribución CloudFront (Price Class 100 por costo) con OAC en S3 y proxy same-origin en /api y /api/*
    this.distribution = new cloudfront.Distribution(this, 'WebDistribution', {
      comment: `FormacionPro CloudFront Distribution (${config.stage})`,
      defaultRootObject: 'index.html',
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      webAclId: webAcl?.attrArn,
      ...optionalCustomDomainProps,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.webBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: securityHeadersPolicy,
        functionAssociations: [
          {
            function: spaRewriteFunction,
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
          },
        ],
      },
      additionalBehaviors: {
        '/api/*': apiBehavior,
        '/api': apiBehavior,
      },
    });

    new CfnOutput(this, 'FrontendBucketName', {
      value: this.webBucket.bucketName,
      description: 'Private S3 bucket hosting static frontend build',
    });

    new CfnOutput(this, 'CloudFrontDistributionId', {
      value: this.distribution.distributionId,
      description: 'CloudFront Distribution ID',
    });

    new CfnOutput(this, 'PublicAppUrl', {
      value: `https://${this.distribution.distributionDomainName}`,
      description: 'Public HTTPS URL of FormacionPro frontend and /api/* proxy',
    });

    new CfnOutput(this, 'WafEnabled', {
      value: String(config.enableWaf),
      description: 'Whether AWS WAFv2 WebACL is currently attached to CloudFront',
    });
  }
}
