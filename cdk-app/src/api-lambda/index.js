const { DynamoDBClient, PutItemCommand, ScanCommand, GetItemCommand } = require('@aws-sdk/client-dynamodb');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { marshall, unmarshall } = require('@aws-sdk/util-dynamodb');
const crypto = require('crypto');

const ddb = new DynamoDBClient({});
const s3 = new S3Client({});
const TABLE_NAME = process.env.TABLE_NAME;
const BUCKET_NAME = process.env.BUCKET_NAME;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': 'http://localhost:3000',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
};

const VALID_TYPES = ['jpeg', 'jpg', 'png', 'pdf'];

const MIME_MAP = {
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  pdf: 'application/pdf',
};

exports.handler = async (event) => {
  const method = event.httpMethod;
  const path = event.resource;

  try {
    if (method === 'OPTIONS') {
      return { statusCode: 200, headers: CORS_HEADERS, body: '' };
    }

    if (method === 'POST' && path === '/documents') {
      const body = JSON.parse(event.body);
      const fileName = body.fileName;
      const ext = fileName.split('.').pop().toLowerCase();

      if (!VALID_TYPES.includes(ext)) {
        return respond(400, { error: `Unsupported file type. Supported: ${VALID_TYPES.join(', ')}` });
      }

      const documentId = crypto.randomUUID();
      const s3Key = `documents/${documentId}/${fileName}`;

      await ddb.send(new PutItemCommand({
        TableName: TABLE_NAME,
        Item: marshall({
          documentId,
          fileName,
          fileType: ext,
          s3Key,
          status: 'PROCESSING',
          uploadedAt: new Date().toISOString(),
        }),
      }));

      const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: s3Key,
        ContentType: MIME_MAP[ext],
      }), { expiresIn: 300 });

      return respond(200, { documentId, uploadUrl });
    }

    if (method === 'GET' && path === '/documents') {
      const result = await ddb.send(new ScanCommand({ TableName: TABLE_NAME }));
      const items = (result.Items || []).map(i => unmarshall(i));
      items.sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
      return respond(200, { documents: items });
    }

    if (method === 'GET' && path === '/documents/{id}') {
      const docId = event.pathParameters.id;
      const result = await ddb.send(new GetItemCommand({
        TableName: TABLE_NAME,
        Key: marshall({ documentId: docId }),
      }));

      if (!result.Item) {
        return respond(404, { error: 'Document not found' });
      }
      return respond(200, unmarshall(result.Item));
    }

    return respond(404, { error: 'Not found' });
  } catch (err) {
    console.error('Error:', err);
    return respond(500, { error: err.message });
  }
};

function respond(statusCode, body) {
  return { statusCode, headers: CORS_HEADERS, body: JSON.stringify(body) };
}
