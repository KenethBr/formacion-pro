/**
 * Stack de autenticación (`AuthStack`): Cognito User Pool, grupos RBAC (`admin`, `student`),
 * dominio Hosted UI y cliente público SPA.
 * Depende de `StageConfig` y exporta `userPool`, `userPoolClient`, `userPoolDomain` y sus CfnOutputs.
 */
import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import type { Construct } from 'constructs';
import type { StageConfig } from './config';

/** Propiedades de entrada para `AuthStack`. */
export interface AuthStackProps extends StackProps {
  config: StageConfig;
}

/** Provisiona la identidad y control de acceso basado en roles en Amazon Cognito. */
export class AuthStack extends Stack {
  public readonly userPool: cognito.UserPool;
  public readonly userPoolClient: cognito.UserPoolClient;
  public readonly userPoolDomain: cognito.UserPoolDomain;

  constructor(scope: Construct, id: string, props: AuthStackProps) {
    super(scope, id, props);
    const { config } = props;

    // User Pool con login por email, política de contraseñas fuerte y recuperación solo por correo (sin costos SMS)
    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `${config.projectName}-users-${config.stage}`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: {
        email: { required: true, mutable: true },
        fullname: { required: false, mutable: true },
      },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
        tempPasswordValidity: Duration.days(3),
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: config.removalPolicy,
    });

    // Grupos RBAC expuestos en el claim `cognito:groups` del JWT
    new cognito.CfnUserPoolGroup(this, 'AdminGroup', {
      userPoolId: this.userPool.userPoolId,
      groupName: 'admin',
      description: 'Administradores de talleres FormacionPro',
      precedence: 1,
    });

    new cognito.CfnUserPoolGroup(this, 'StudentGroup', {
      userPoolId: this.userPool.userPoolId,
      groupName: 'student',
      description: 'Estudiantes registrados en FormacionPro',
      precedence: 2,
    });

    // Dominio Hosted UI con sufijo de cuenta para asegurar unicidad global
    const accountSuffix = this.account.slice(-6);
    this.userPoolDomain = this.userPool.addDomain('HostedUiDomain', {
      cognitoDomain: {
        domainPrefix: `${config.projectName}-${config.stage}-${accountSuffix}`,
      },
    });

    // Cliente público SPA: sin client secret, Authorization Code + PKCE, SRP, revocación y anti-enumeración
    this.userPoolClient = this.userPool.addClient('WebAppClient', {
      userPoolClientName: `${config.projectName}-web-client-${config.stage}`,
      generateSecret: false,
      authFlows: {
        userSrp: true,
        userPassword: true,
      },
      enableTokenRevocation: true,
      preventUserExistenceErrors: true,
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(7),
      oAuth: {
        flows: {
          authorizationCodeGrant: true,
        },
        scopes: [cognito.OAuthScope.EMAIL, cognito.OAuthScope.OPENID, cognito.OAuthScope.PROFILE],
        callbackUrls: ['http://localhost:5173/'],
        logoutUrls: ['http://localhost:5173/'],
      },
    });

    new CfnOutput(this, 'UserPoolId', {
      value: this.userPool.userPoolId,
      description: 'Amazon Cognito User Pool ID',
    });

    new CfnOutput(this, 'UserPoolClientId', {
      value: this.userPoolClient.userPoolClientId,
      description: 'Amazon Cognito public SPA App Client ID',
    });

    new CfnOutput(this, 'HostedUiUrl', {
      value: this.userPoolDomain.baseUrl(),
      description: 'Optional Cognito Hosted UI base URL',
    });
  }
}
