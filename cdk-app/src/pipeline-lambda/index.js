const { DynamoDBClient, UpdateItemCommand } = require('@aws-sdk/client-dynamodb');
const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { marshall } = require('@aws-sdk/util-dynamodb');

const ddb = new DynamoDBClient({});
const s3 = new S3Client({});
const bedrock = new BedrockRuntimeClient({ region: 'us-east-1' });
const TABLE_NAME = process.env.TABLE_NAME;
const MODEL_ID = process.env.MODEL_ID;

const MIME_MAP = {
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  pdf: 'application/pdf',
};

exports.handler = async (event) => {
  const record = event.Records[0];
  const bucket = record.s3.bucket.name;
  const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, ' '));

  // Extract documentId from key: documents/{documentId}/{filename}
  const parts = key.split('/');
  const documentId = parts[1];
  const fileName = parts.slice(2).join('/');
  const ext = fileName.split('.').pop().toLowerCase();

  console.log(`Processing document: ${documentId}, file: ${fileName}, type: ${ext}`);

  try {
    // Read file from S3
    const s3Resp = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const bodyBytes = await s3Resp.Body.transformToByteArray();
    const base64Data = Buffer.from(bodyBytes).toString('base64');

    // Build content block based on file type
    const mediaType = MIME_MAP[ext];
    let contentBlock;
    if (ext === 'pdf') {
      contentBlock = {
        type: 'document',
        source: { type: 'base64', media_type: mediaType, data: base64Data },
      };
    } else {
      contentBlock = {
        type: 'image',
        source: { type: 'base64', media_type: mediaType, data: base64Data },
      };
    }

    // Task 1: OCR / Data Extraction
    console.log('Task 1: OCR/Data Extraction');
    const extractionResp = await callBedrock([
      contentBlock,
      { type: 'text', text: 'Extract all key-value pairs from this document. Return ONLY a valid JSON object with the extracted key-value pairs. Do not wrap in markdown code fences. Do not include any explanation.' },
    ]);

    const extractedData = parseJsonResponse(extractionResp);
    await updateDoc(documentId, {
      ':ed': { M: marshall(extractedData) },
    }, 'SET extractedData = :ed');

    console.log('Task 1 complete. Extracted keys:', Object.keys(extractedData));

    // Task 2: Classification
    console.log('Task 2: Classification');
    const classResp = await callBedrock([
      contentBlock,
      { type: 'text', text: `Based on this document, classify it into exactly ONE of these categories: Dietary Supplement, Stationery, Kitchen Supplies, Medicine, Driver License, Invoice, W2, Other. Return ONLY a JSON object with "category" and "confidence" (0-1) fields. No markdown fences, no explanation.` },
    ]);

    const classResult = parseJsonResponse(classResp);
    const category = classResult.category || 'Other';
    const confidence = classResult.confidence || 0;

    await updateDoc(documentId, {
      ':cat': { S: category },
      ':conf': { N: String(confidence) },
    }, 'SET classification = :cat, classificationConfidence = :conf');

    console.log(`Task 2 complete. Category: ${category}, Confidence: ${confidence}`);

    // Task 3: Summarization
    console.log('Task 3: Summarization');
    const summaryResp = await callBedrock([
      contentBlock,
      { type: 'text', text: 'Provide a concise summary of this document in 2-4 sentences. Return only the summary text, no JSON, no markdown.' },
    ]);

    await updateDoc(documentId, {
      ':sum': { S: summaryResp },
      ':st': { S: 'COMPLETED' },
    }, 'SET summary = :sum, #st = :st');

    console.log('Task 3 complete. Document processing finished.');

  } catch (err) {
    console.error('Pipeline error:', err);
    await updateDoc(documentId, {
      ':st': { S: 'FAILED' },
      ':err': { S: err.message },
    }, 'SET #st = :st, #err = :err').catch(e => console.error('Failed to update error status:', e));
  }
};

async function callBedrock(content) {
  const resp = await bedrock.send(new InvokeModelCommand({
    modelId: MODEL_ID,
    contentType: 'application/json',
    accept: 'application/json',
    body: JSON.stringify({
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 4096,
      messages: [{ role: 'user', content }],
    }),
  }));

  const result = JSON.parse(new TextDecoder().decode(resp.body));
  return result.content[0].text;
}

function parseJsonResponse(text) {
  // Strip markdown code fences if present
  let cleaned = text.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    // Try to find JSON object in the text
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    throw new Error(`Failed to parse JSON from response: ${cleaned.substring(0, 200)}`);
  }
}

async function updateDoc(documentId, values, updateExpr) {
  const params = {
    TableName: TABLE_NAME,
    Key: marshall({ documentId }),
    UpdateExpression: updateExpr,
    ExpressionAttributeValues: values,
  };

  // Add expression attribute names for reserved words
  if (updateExpr.includes('#st')) {
    params.ExpressionAttributeNames = { ...params.ExpressionAttributeNames, '#st': 'status' };
  }
  if (updateExpr.includes('#err')) {
    params.ExpressionAttributeNames = { ...params.ExpressionAttributeNames, '#err': 'error' };
  }

  await ddb.send(new UpdateItemCommand(params));
}
