# Design Document

## Introduction

This document describes the technical architecture and design for the Intelligent Document Processing (IDP) application. The system uses AWS services (S3, Lambda, DynamoDB, Bedrock, API Gateway) orchestrated via CDK, with a React frontend hosted locally.

## Architecture Overview

```
┌─────────────┐       ┌───────────────┐       ┌──────────┐
│  React UI   │──────▶│ API Gateway   │──────▶│  Lambda   │
│  (Local)    │◀──────│  (REST API)   │◀──────│ (API)     │
└─────────────┘       └───────────────┘       └────┬─────┘
                                                   │
                                              ┌────▼─────┐
                                              │   S3      │
                                              │  Bucket   │
                                              └────┬─────┘
                                                   │ S3 Event
                                              ┌────▼──────────┐
                                              │  Lambda        │
                                              │  (Pipeline)    │
                                              │                │
                                              │  1. OCR/Extract│
                                              │  2. Classify   │
                                              │  3. Summarize  │
                                              └────┬──────────┘
                                                   │
                                    ┌──────────────┼──────────────┐
                                    │              │              │
                               ┌────▼────┐   ┌────▼─────┐  ┌────▼────┐
                               │ Bedrock │   │ DynamoDB  │  │   S3    │
                               │ Claude  │   │ (Results) │  │ (Docs)  │
                               └─────────┘   └──────────┘  └─────────┘
```

## Components

### 1. Frontend (React - Local)

- Single-page React application hosted locally (`localhost:3000`)
- Pages:
  - **Upload Page**: File picker with drag-and-drop, upload button, format validation (.jpeg, .jpg, .png, .pdf)
  - **Documents List Page**: Table of all documents with status (Processing/Completed/Failed)
  - **Document Detail Page**: Shows extracted key-value pairs, classification, and summary
- Communicates with backend via API Gateway REST endpoints
- Polls for status updates on processing documents

### 2. API Gateway (REST API)

Exposes the following endpoints:

| Method | Path | Description |
|--------|------|-------------|
| POST | /documents | Upload a document (returns presigned URL + document ID) |
| GET | /documents | List all documents with status |
| GET | /documents/{id} | Get document details and processing results |

### 3. API Lambda Function (Node.js)

Handles API requests from API Gateway:

- **POST /documents**: Generates a unique document ID, creates a DynamoDB record with status "PROCESSING", generates a presigned S3 PUT URL, returns both to the client. The frontend then uploads directly to S3 using the presigned URL.
- **GET /documents**: Scans DynamoDB for all document records, returns list.
- **GET /documents/{id}**: Queries DynamoDB for a specific document, returns full results.

### 4. S3 Bucket (Document Storage)

- Stores uploaded documents with key format: `documents/{documentId}/{originalFilename}`
- S3 event notification triggers the Pipeline Lambda on object creation under `documents/` prefix

### 5. Pipeline Lambda Function (Node.js)

Triggered by S3 `PutObject` events. Executes three sequential tasks:

#### Task 1 - OCR / Data Extraction
- Reads the document from S3
- Determines content type from file extension:
  - `.pdf` → sends to Bedrock Claude as `document` type (base64-encoded, media type `application/pdf`)
  - `.jpeg`, `.jpg` → sends as `image` type (base64-encoded, media type `image/jpeg`)
  - `.png` → sends as `image` type (base64-encoded, media type `image/png`)
- Prompt instructs Claude to extract all key-value pairs as JSON
- Parses response: strips markdown code fences (```json ... ```) if present, then parses JSON
- Stores extracted key-value pairs in DynamoDB

#### Task 2 - Document Classification
- Uses extracted text from Task 1 plus the original document
- Prompt instructs Claude to classify into exactly one category:
  - Dietary Supplement, Stationery, Kitchen Supplies, Medicine, Driver License, Invoice, W2, Other
- Stores classification result and confidence in DynamoDB

#### Task 3 - Document Summarization
- Uses extracted text from Task 1
- Prompt instructs Claude to generate a concise summary
- Stores summary in DynamoDB
- Updates document status to "COMPLETED"

**Error Handling**: If any task fails, the pipeline records the error in DynamoDB, sets status to "FAILED", and stops processing.

**Timeout**: Pipeline Lambda timeout set to 120 seconds to accommodate Bedrock API calls.

### 6. DynamoDB Table

**Table Name**: `idp-documents`

**Key Schema**:
- Partition Key: `documentId` (String)

**Attributes**:

| Attribute | Type | Description |
|-----------|------|-------------|
| documentId | String | Unique document identifier (UUID) |
| fileName | String | Original filename |
| fileType | String | File extension (jpeg, png, pdf) |
| s3Key | String | S3 object key |
| status | String | PROCESSING / COMPLETED / FAILED |
| uploadedAt | String | ISO 8601 timestamp |
| extractedData | Map | Key-value pairs from OCR extraction |
| classification | String | Document category |
| classificationConfidence | Number | Confidence score (0-1) |
| summary | String | Document summary text |
| error | String | Error message if failed |

### 7. Amazon Bedrock (Claude)

- Model: Claude (anthropic.claude-sonnet-4-20250514)
- Used for all three pipeline tasks via `InvokeModel` API
- Content type handling:
  - PDF: `{ type: "document", source: { type: "base64", media_type: "application/pdf", data: <base64> } }`
  - Images: `{ type: "image", source: { type: "base64", media_type: "image/jpeg|image/png", data: <base64> } }`

## Sequence Diagram

### Document Upload Flow
```
User        React UI       API GW       API Lambda      S3         DynamoDB
 │            │              │              │            │            │
 │──upload──▶│              │              │            │            │
 │            │──POST /docs─▶│              │            │            │
 │            │              │──invoke─────▶│            │            │
 │            │              │              │──put item─▶│            │
 │            │              │              │◀───ok──────│            │
 │            │              │              │──presign──▶│            │
 │            │              │◀──{id,url}───│            │            │
 │            │◀──{id,url}───│              │            │            │
 │            │──PUT(file)──────────────────────────────▶│            │
 │◀──done────│              │              │            │            │
```

### IDP Pipeline Flow
```
S3 Event     Pipeline Lambda      Bedrock Claude      DynamoDB
   │              │                     │                 │
   │──trigger────▶│                     │                 │
   │              │──get object────────▶│(S3)             │
   │              │◀──document──────────│                 │
   │              │                     │                 │
   │              │──Task1: Extract────▶│                 │
   │              │◀──JSON KV pairs─────│                 │
   │              │──store extraction──▶│─────────────────▶
   │              │                     │                 │
   │              │──Task2: Classify───▶│                 │
   │              │◀──category──────────│                 │
   │              │──store class───────▶│─────────────────▶
   │              │                     │                 │
   │              │──Task3: Summarize──▶│                 │
   │              │◀──summary───────────│                 │
   │              │──store summary + ──▶│─────────────────▶
   │              │  status=COMPLETED   │                 │
```

## Infrastructure (CDK)

All infrastructure is defined in a single CDK stack using TypeScript:

- **S3 Bucket**: Document storage with event notifications
- **DynamoDB Table**: Results storage, PAY_PER_REQUEST billing
- **API Lambda**: Node.js 20.x, handles REST API requests
- **Pipeline Lambda**: Node.js 20.x, 120s timeout, 512MB memory, triggered by S3 events
- **API Gateway**: REST API with CORS enabled for localhost
- **IAM Roles**: Least-privilege policies for Lambda functions (S3 read/write, DynamoDB read/write, Bedrock invoke)

## Technology Stack

| Component | Technology |
|-----------|-----------|
| Frontend | React (local, localhost:3000) |
| API | API Gateway (REST) + Lambda (Node.js 20.x) |
| Pipeline | Lambda (Node.js 20.x) |
| Storage | S3 (documents), DynamoDB (results) |
| AI/ML | Amazon Bedrock (Claude) |
| IaC | AWS CDK (TypeScript) |

## Deployment

- CDK deploys all AWS resources (S3, DynamoDB, Lambdas, API Gateway)
- Frontend runs locally via `npm start`
- No CI/CD pipeline — simple `cdk deploy` command
- Sample documents from `~/ea_sample_docs/idp_docs/` can be uploaded through the UI for testing
