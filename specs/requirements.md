# Requirements Document

## Introduction

This document defines the requirements for the Intelligent Document Processing (IDP) application. The system allows users to upload documents (JPEG, PNG, PDF) through a web UI, processes them through a three-stage pipeline (OCR/Data Extraction, Classification, Summarization) using AWS Bedrock Claude, stores results in DynamoDB, and displays the results back in the UI.

## Requirements

### Requirement 1: Document Upload UI
**User Story:** As a user, I want to upload documents through a simple web interface, so that I can submit documents for processing without needing technical knowledge.

#### Acceptance Criteria
1.1. WHEN a user navigates to the application THE SYSTEM SHALL display a document upload interface with a file picker and upload button.
1.2. WHEN a user selects a file THE SYSTEM SHALL only accept files with extensions .jpeg, .jpg, .png, and .pdf.
1.3. WHEN a user selects an unsupported file type THE SYSTEM SHALL display an error message indicating the supported formats.
1.4. WHEN a user clicks the upload button with a valid file selected THE SYSTEM SHALL upload the file and display a confirmation with the document ID.
1.5. WHEN a file upload is in progress THE SYSTEM SHALL display a loading indicator.

### Requirement 2: Document Storage in S3
**User Story:** As a system operator, I want uploaded documents stored in S3, so that they are durably stored and can trigger downstream processing.

#### Acceptance Criteria
2.1. WHEN a document is uploaded through the UI THE SYSTEM SHALL store the document in an S3 bucket with a unique key.
2.2. WHEN a document is successfully stored in S3 THE SYSTEM SHALL trigger the IDP pipeline automatically.
2.3. WHEN a document is stored THE SYSTEM SHALL create a corresponding record in DynamoDB with status "PROCESSING" and metadata (filename, upload timestamp, file type).

### Requirement 3: OCR / Data Extraction (Pipeline Task 1)
**User Story:** As a user, I want the system to extract key-value pairs from my documents, so that I can get structured data from unstructured documents.

#### Acceptance Criteria
3.1. WHEN a PDF document is submitted for extraction THE SYSTEM SHALL send it to Bedrock Claude as a `document` content type.
3.2. WHEN a JPEG or PNG image is submitted for extraction THE SYSTEM SHALL send it to Bedrock Claude as an `image` content type.
3.3. WHEN Bedrock Claude returns extracted data THE SYSTEM SHALL parse the response as JSON key-value pairs.
3.4. WHEN Bedrock Claude returns JSON wrapped in markdown code fences (```json ... ```) THE SYSTEM SHALL strip the markdown wrapping and parse the inner JSON correctly.
3.5. WHEN extraction completes THE SYSTEM SHALL store the extracted key-value pairs in DynamoDB associated with the document record.
3.6. WHEN extraction fails THE SYSTEM SHALL record the error in DynamoDB and set the task status to "FAILED".

### Requirement 4: Document Classification (Pipeline Task 2)
**User Story:** As a user, I want my documents automatically classified into categories, so that I can organize and route them appropriately.

#### Acceptance Criteria
4.1. WHEN a document has completed OCR extraction THE SYSTEM SHALL classify it into one of the following categories: Dietary Supplement, Stationery, Kitchen Supplies, Medicine, Driver License, Invoice, W2, Other.
4.2. WHEN classification is performed THE SYSTEM SHALL use Bedrock Claude with the extracted text and document content.
4.3. WHEN classification completes THE SYSTEM SHALL store the category and confidence in DynamoDB associated with the document record.
4.4. WHEN a document does not match any specific category THE SYSTEM SHALL classify it as "Other".

### Requirement 5: Document Summarization (Pipeline Task 3)
**User Story:** As a user, I want a summary of my document, so that I can quickly understand its contents without reading the entire document.

#### Acceptance Criteria
5.1. WHEN a document has completed classification THE SYSTEM SHALL generate a summary using Bedrock Claude.
5.2. WHEN summarization completes THE SYSTEM SHALL store the summary text in DynamoDB associated with the document record.
5.3. WHEN all three pipeline tasks complete successfully THE SYSTEM SHALL update the document status to "COMPLETED" in DynamoDB.

### Requirement 6: Results Display
**User Story:** As a user, I want to view the processing results in the web UI, so that I can see extracted data, classification, and summary for my documents.

#### Acceptance Criteria
6.1. WHEN a user navigates to the results view THE SYSTEM SHALL display a list of all processed documents with their status.
6.2. WHEN a user selects a completed document THE SYSTEM SHALL display the extracted key-value pairs, classification category, and summary.
6.3. WHEN a document is still processing THE SYSTEM SHALL display the current status and completed steps.
6.4. WHEN a user refreshes or polls THE SYSTEM SHALL show the latest processing status.

### Requirement 7: API Backend
**User Story:** As a frontend application, I need API endpoints to upload documents and retrieve results, so that the UI can communicate with the backend services.

#### Acceptance Criteria
7.1. WHEN the frontend sends a document upload request THE SYSTEM SHALL provide an API endpoint that accepts the file and returns a document ID.
7.2. WHEN the frontend requests document results THE SYSTEM SHALL provide an API endpoint that returns the processing status and results for a given document ID.
7.3. WHEN the frontend requests all documents THE SYSTEM SHALL provide an API endpoint that returns a list of all documents with their statuses.
