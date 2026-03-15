# Specification Development Task

## Project
- Project Name: intelligent-document-processing
- Folder Name: intelligent-document-processing-031520261420
- Project Path: /home/pandson/echo-architect-artifacts/intelligent-document-processing-031520261420

## User Requirements

Build an Intelligent Document Processing (IDP) application with the following requirements:

1. **User Interface**: Simple web UI for uploading documents and displaying results.

2. **Document Upload & Storage**: Upload documents through the UI, store them in AWS S3 storage, and trigger the IDP pipeline.

3. **IDP Pipeline** (3 tasks in order):
   - **Task 1 - OCR/Data Extraction**: Run OCR to extract contents as key-value pairs in JSON format (handle markdown-wrapped JSON correctly). Support JPEG, PNG, and PDF file formats. Different services handle formats differently: Bedrock Claude handles PDF as `document` and images as `image`.
   - **Task 2 - Document Classification**: Classify documents into categories: Dietary Supplement, Stationery, Kitchen Supplies, Medicine, Driver License, Invoice, W2, Other.
   - **Task 3 - Document Summarization**: Generate a summary of the document.

4. **Results Storage & Display**: Store results of each task in DynamoDB and display results in the UI once all 3 tasks complete.

5. **Supported File Formats**: JPEG, PNG, PDF

6. **Sample Documents Available** at ~/ea_sample_docs/idp_docs:
   - DriversLicense.jpeg
   - Invoice.png
   - Receipt_26Aug2025_084539.pdf

## Specifications Output
Create specifications in a folder named "specs" under the project path with these files:
- requirements.md
- design.md
- tasks.md
