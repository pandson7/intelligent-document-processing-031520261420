# Implementation Plan

- [ ] 1. Initialize CDK project and define infrastructure stack
    - Create CDK TypeScript project under `cdk-app/` directory
    - Define S3 bucket for document storage with event notifications on `documents/` prefix
    - Define DynamoDB table `idp-documents` with `documentId` (String) as partition key, PAY_PER_REQUEST billing
    - Define API Lambda function (Node.js 20.x) with permissions for S3 (read/write), DynamoDB (read/write)
    - Define Pipeline Lambda function (Node.js 20.x, 120s timeout, 512MB memory) with permissions for S3 (read), DynamoDB (read/write), Bedrock (invoke model)
    - Configure S3 event notification to trigger Pipeline Lambda on object creation under `documents/` prefix
    - Define API Gateway REST API with CORS enabled for `http://localhost:3000`
    - Configure API Gateway routes: POST /documents, GET /documents, GET /documents/{id}
    - Output API Gateway URL and S3 bucket name from stack
    - Write unit tests for CDK stack to verify resource creation
    - _Requirements: 2.1, 2.2, 7.1, 7.2, 7.3_

- [ ] 2. Implement API Lambda function
    - Create `src/api-lambda/` directory with `index.mjs` handler
    - Implement POST /documents handler: generate UUID document ID, create DynamoDB record (documentId, fileName, fileType, s3Key, status=PROCESSING, uploadedAt), generate presigned S3 PUT URL for `documents/{documentId}/{filename}`, return `{ documentId, uploadUrl }`
    - Implement GET /documents handler: scan DynamoDB table, return list of documents with id, fileName, status, uploadedAt
    - Implement GET /documents/{id} handler: query DynamoDB by documentId, return full document record including extractedData, classification, summary
    - Add input validation for file type (jpeg, jpg, png, pdf only)
    - Add CORS response headers to all responses
    - Write unit tests for each endpoint handler
    - _Requirements: 1.2, 1.3, 2.1, 2.3, 7.1, 7.2, 7.3_

- [ ] 3. Implement Pipeline Lambda - OCR/Data Extraction (Task 1)
    - Create `src/pipeline-lambda/` directory with `index.mjs` handler
    - Parse S3 event to extract bucket name and object key
    - Extract documentId from S3 key pattern `documents/{documentId}/{filename}`
    - Read document from S3 as base64
    - Determine file type from extension and set Bedrock content type: PDF → `document` (media_type: application/pdf), JPEG/JPG → `image` (media_type: image/jpeg), PNG → `image` (media_type: image/png)
    - Call Bedrock Claude (anthropic.claude-sonnet-4-20250514) with prompt to extract all key-value pairs as JSON
    - Parse response: strip markdown code fences (```json ... ```) if present, then JSON.parse
    - Update DynamoDB record with extractedData field
    - Handle errors: update DynamoDB status to FAILED with error message
    - Write unit tests for content type detection and markdown JSON parsing
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [ ] 4. Implement Pipeline Lambda - Document Classification (Task 2)
    - After successful extraction, call Bedrock Claude with extracted text and document
    - Prompt Claude to classify into exactly one category: Dietary Supplement, Stationery, Kitchen Supplies, Medicine, Driver License, Invoice, W2, Other
    - Prompt to return JSON with `category` and `confidence` fields
    - Parse response, strip markdown fences if present
    - Update DynamoDB record with classification and classificationConfidence fields
    - Handle errors: update DynamoDB status to FAILED with error message
    - Write unit tests for classification response parsing
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [ ] 5. Implement Pipeline Lambda - Document Summarization (Task 3)
    - After successful classification, call Bedrock Claude with extracted text
    - Prompt Claude to generate a concise summary of the document
    - Update DynamoDB record with summary field
    - Update document status to COMPLETED
    - Handle errors: update DynamoDB status to FAILED with error message
    - Write unit tests for summarization flow
    - _Requirements: 5.1, 5.2, 5.3_

- [ ] 6. Build React frontend - Upload page
    - Initialize React app under `frontend/` directory
    - Create Upload page component with file picker (accept .jpeg, .jpg, .png, .pdf)
    - Add file type validation with error message for unsupported formats
    - Implement upload flow: call POST /documents API, receive presigned URL, PUT file to S3 via presigned URL
    - Display loading indicator during upload
    - Display success confirmation with document ID after upload
    - Configure API base URL from environment variable (API Gateway URL)
    - Write unit tests for file validation logic
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [ ] 7. Build React frontend - Documents list and detail pages
    - Create Documents List page: fetch GET /documents, display table with columns (fileName, status, uploadedAt)
    - Add status badges (Processing=yellow, Completed=green, Failed=red)
    - Create Document Detail page: fetch GET /documents/{id}, display extracted key-value pairs as a table, classification category and confidence, summary text
    - Show processing status and completed steps for in-progress documents
    - Add auto-refresh/polling (every 5 seconds) for documents in PROCESSING status
    - Add navigation between pages (upload, list, detail)
    - Write unit tests for component rendering
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [ ] 8. Deploy and end-to-end testing
    - Run `cdk deploy` to provision all AWS resources
    - Start React frontend locally with `npm start`
    - Upload sample documents (DriversLicense.jpeg, Invoice.png, Receipt_26Aug2025_084539.pdf) from `~/ea_sample_docs/idp_docs/`
    - Verify each document processes through all 3 pipeline stages
    - Verify extracted data, classification, and summary display correctly in UI
    - Verify error handling by uploading an unsupported file type
    - _Requirements: 1.1, 1.4, 2.2, 3.1, 3.2, 4.1, 5.1, 6.1, 6.2_
