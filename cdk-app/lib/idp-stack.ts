import * as cdk from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3n from 'aws-cdk-lib/aws-s3-notifications';
import { Construct } from 'constructs';
import * as path from 'path';

const SUFFIX = '031520261420';

export class IdpStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const accountId = cdk.Stack.of(this).account;

    // S3 Bucket
    const docBucket = new s3.Bucket(this, `IdpDocBucket${SUFFIX}`, {
      bucketName: `idp-documents-${SUFFIX}`,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
      cors: [{
        allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.PUT, s3.HttpMethods.POST],
        allowedOrigins: ['http://localhost:3000'],
        allowedHeaders: ['*'],
        exposedHeaders: ['ETag'],
      }],
    });

    // DynamoDB Table
    const docTable = new dynamodb.Table(this, `IdpDocTable${SUFFIX}`, {
      tableName: `idp-documents-${SUFFIX}`,
      partitionKey: { name: 'documentId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PROVISIONED,
      readCapacity: 5,
      writeCapacity: 5,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    docTable.autoScaleReadCapacity({ minCapacity: 5, maxCapacity: 25 });
    docTable.autoScaleWriteCapacity({ minCapacity: 5, maxCapacity: 25 });

    // API Lambda
    const apiLambda = new lambda.Function(this, `IdpApiLambda${SUFFIX}`, {
      functionName: `idp-api-${SUFFIX}`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../src/api-lambda')),
      timeout: cdk.Duration.seconds(30),
      environment: {
        TABLE_NAME: docTable.tableName,
        BUCKET_NAME: docBucket.bucketName,
      },
    });

    docBucket.grantReadWrite(apiLambda);
    docTable.grantReadWriteData(apiLambda);

    // Pipeline Lambda
    const pipelineLambda = new lambda.Function(this, `IdpPipelineLambda${SUFFIX}`, {
      functionName: `idp-pipeline-${SUFFIX}`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../src/pipeline-lambda')),
      timeout: cdk.Duration.seconds(300),
      memorySize: 512,
      environment: {
        TABLE_NAME: docTable.tableName,
        BUCKET_NAME: docBucket.bucketName,
        MODEL_ID: `arn:aws:bedrock:us-east-1:${accountId}:inference-profile/global.anthropic.claude-sonnet-4-20250514-v1:0`,
      },
    });

    docBucket.grantRead(pipelineLambda);
    docTable.grantReadWriteData(pipelineLambda);

    pipelineLambda.addToRolePolicy(new iam.PolicyStatement({
      actions: ['bedrock:InvokeModel'],
      resources: [
        `arn:aws:bedrock:us-east-1:${accountId}:inference-profile/global.anthropic.claude-sonnet-4-20250514-v1:0`,
        'arn:aws:bedrock:*::foundation-model/anthropic.claude-sonnet-4-20250514-v1:0',
      ],
    }));

    // S3 event trigger
    docBucket.addEventNotification(
      s3.EventType.OBJECT_CREATED,
      new s3n.LambdaDestination(pipelineLambda),
      { prefix: 'documents/' }
    );

    // API Gateway
    const api = new apigateway.RestApi(this, `IdpApi${SUFFIX}`, {
      restApiName: `idp-api-${SUFFIX}`,
      defaultCorsPreflightOptions: {
        allowOrigins: ['http://localhost:3000'],
        allowMethods: apigateway.Cors.ALL_METHODS,
        allowHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
      },
    });

    const lambdaIntegration = new apigateway.LambdaIntegration(apiLambda);

    const documents = api.root.addResource('documents');
    documents.addMethod('POST', lambdaIntegration);
    documents.addMethod('GET', lambdaIntegration);

    const singleDoc = documents.addResource('{id}');
    singleDoc.addMethod('GET', lambdaIntegration);

    new cdk.CfnOutput(this, 'ApiUrl', { value: api.url });
    new cdk.CfnOutput(this, 'BucketName', { value: docBucket.bucketName });
    new cdk.CfnOutput(this, 'TableName', { value: docTable.tableName });
  }
}
