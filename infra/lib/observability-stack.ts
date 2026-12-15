/**
 * Stack de observabilidad (`ObservabilityStack`): 4 alarmas CloudWatch conectadas a SNS,
 * 1 dashboard operativo y presupuesto mensual en AWS Budgets (todo dentro de Always Free).
 * Depende de `ApiStack`, `DataStack` y `EventsStack`; exporta `DashboardName`.
 */
import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import type * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cwActions from 'aws-cdk-lib/aws-cloudwatch-actions';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as lambda from 'aws-cdk-lib/aws-lambda';
import type * as sns from 'aws-cdk-lib/aws-sns';
import type * as sqs from 'aws-cdk-lib/aws-sqs';
import type { Construct } from 'constructs';
import type { StageConfig } from './config';

/** Propiedades de entrada para `ObservabilityStack`. */
export interface ObservabilityStackProps extends StackProps {
  config: StageConfig;
  restApi: apigateway.RestApi;
  workshopsTable: dynamodb.Table;
  lambdaFunctions: lambda.IFunction[];
  deadLetterQueue: sqs.IQueue;
  notificationsTopic: sns.ITopic;
}

/** Centraliza alarmas operativas, dashboard de CloudWatch y control de costos con AWS Budgets. */
export class ObservabilityStack extends Stack {
  constructor(scope: Construct, id: string, props: ObservabilityStackProps) {
    super(scope, id, props);
    const { config, restApi, workshopsTable, lambdaFunctions, deadLetterQueue, notificationsTopic } = props;

    // Acción compartida que envía las alarmas disparadas al tópico SNS
    const snsAction = new cwActions.SnsAction(notificationsTopic);

    // Alarma 1: errores 5XX en API Gateway
    const api5xxAlarm = new cloudwatch.Alarm(this, 'Api5xxAlarm', {
      alarmName: `${config.projectName}-api-5xx-${config.stage}`,
      alarmDescription: 'Triggers when API Gateway returns 5XX server errors',
      metric: restApi.metricServerError({ period: Duration.minutes(5), statistic: 'Sum' }),
      threshold: 1,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    api5xxAlarm.addAlarmAction(snsAction);

    // Alarma 2: latencia P95 de API Gateway > 3000 ms durante 2 períodos consecutivos
    const apiLatencyAlarm = new cloudwatch.Alarm(this, 'ApiLatencyP95Alarm', {
      alarmName: `${config.projectName}-api-latency-p95-${config.stage}`,
      alarmDescription: 'Triggers when API Gateway P95 latency exceeds 3000 ms',
      metric: restApi.metricLatency({ period: Duration.minutes(5), statistic: 'p95' }),
      threshold: 3000,
      evaluationPeriods: 2,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    apiLatencyAlarm.addAlarmAction(snsAction);

    // Alarma 3: throttles de Lambda (1 métrica para mantenerse dentro de 10 alarmas Always Free)
    const primaryLambda = lambdaFunctions[0];
    if (primaryLambda) {
      const lambdaThrottleAlarm = new cloudwatch.Alarm(this, 'LambdaThrottleAlarm', {
        alarmName: `${config.projectName}-lambda-throttles-${config.stage}`,
        alarmDescription: 'Triggers when critical Lambda invocations are throttled',
        metric: primaryLambda.metricThrottles({ period: Duration.minutes(5), statistic: 'Sum' }),
        threshold: 1,
        evaluationPeriods: 1,
        comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });
      lambdaThrottleAlarm.addAlarmAction(snsAction);
    }

    // Alarma 4: mensajes visibles en la SQS Dead-Letter Queue
    const dlqAlarm = new cloudwatch.Alarm(this, 'EventsDlqAlarm', {
      alarmName: `${config.projectName}-dlq-messages-${config.stage}`,
      alarmDescription: 'Triggers when failed events land in the SQS Dead-Letter Queue',
      metric: deadLetterQueue.metricApproximateNumberOfMessagesVisible({
        period: Duration.minutes(5),
        statistic: 'Maximum',
      }),
      threshold: 1,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    dlqAlarm.addAlarmAction(snsAction);

    // Dashboard de CloudWatch (1 dashboard dentro del límite Always Free de 3 dashboards)
    const dashboard = new cloudwatch.Dashboard(this, 'OperationsDashboard', {
      dashboardName: `${config.projectName}-dashboard-${config.stage}`,
    });

    dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'API Gateway - Requests & Errors (4XX / 5XX)',
        width: 12,
        left: [
          restApi.metricCount({ period: Duration.minutes(5), statistic: 'Sum', label: 'Requests' }),
          restApi.metricClientError({ period: Duration.minutes(5), statistic: 'Sum', label: '4XX Errors' }),
          restApi.metricServerError({ period: Duration.minutes(5), statistic: 'Sum', label: '5XX Errors' }),
        ],
      }),
      new cloudwatch.GraphWidget({
        title: 'API Gateway - Latency (Average & P95 ms)',
        width: 12,
        left: [
          restApi.metricLatency({ period: Duration.minutes(5), statistic: 'Average', label: 'Avg ms' }),
          restApi.metricLatency({ period: Duration.minutes(5), statistic: 'p95', label: 'P95 ms' }),
        ],
      })
    );

    dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'Lambda - Errors & Duration P95',
        width: 12,
        left: lambdaFunctions
          .slice(0, 5)
          .map((fn) => fn.metricErrors({ period: Duration.minutes(5), statistic: 'Sum' })),
        right: lambdaFunctions
          .slice(0, 5)
          .map((fn) => fn.metricDuration({ period: Duration.minutes(5), statistic: 'p95' })),
      }),
      new cloudwatch.GraphWidget({
        title: 'DynamoDB - Consumed RCU / WCU & SQS DLQ',
        width: 12,
        left: [
          workshopsTable.metricConsumedReadCapacityUnits({ period: Duration.minutes(5), statistic: 'Sum' }),
          workshopsTable.metricConsumedWriteCapacityUnits({ period: Duration.minutes(5), statistic: 'Sum' }),
        ],
        right: [
          deadLetterQueue.metricApproximateNumberOfMessagesVisible({
            period: Duration.minutes(5),
            statistic: 'Maximum',
            label: 'DLQ Visible',
          }),
        ],
      })
    );

    // Presupuesto mensual en AWS Budgets (gratis hasta 2 por cuenta): alerta al 80% real y 100% proyectado
    if (config.alertEmail) {
      new budgets.CfnBudget(this, 'MonthlyCostBudget', {
        budget: {
          budgetName: `${config.projectName}-monthly-budget-${config.stage}`,
          budgetType: 'COST',
          timeUnit: 'MONTHLY',
          budgetLimit: {
            amount: config.monthlyBudgetUsd,
            unit: 'USD',
          },
        },
        notificationsWithSubscribers: [
          {
            notification: {
              notificationType: 'ACTUAL',
              comparisonOperator: 'GREATER_THAN',
              threshold: 80,
              thresholdType: 'PERCENTAGE',
            },
            subscribers: [
              {
                subscriptionType: 'EMAIL',
                address: config.alertEmail,
              },
            ],
          },
          {
            notification: {
              notificationType: 'FORECASTED',
              comparisonOperator: 'GREATER_THAN',
              threshold: 100,
              thresholdType: 'PERCENTAGE',
            },
            subscribers: [
              {
                subscriptionType: 'EMAIL',
                address: config.alertEmail,
              },
            ],
          },
        ],
      });
    }

    new CfnOutput(this, 'DashboardName', {
      value: dashboard.dashboardName,
      description: 'CloudWatch Operations Dashboard name',
    });
  }
}
