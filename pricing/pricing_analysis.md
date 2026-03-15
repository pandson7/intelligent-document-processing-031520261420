# AWS Pricing Estimation: Intelligent Document Processing (IDP)

**Date:** March 15, 2026  
**Region:** US East (N. Virginia) - us-east-1  
**Pricing Model:** On-Demand  

---

## 1. Solution Overview

The IDP solution processes uploaded documents (PDF, JPEG, PNG) through a three-stage AI pipeline: OCR/extraction, classification, and summarization using Amazon Bedrock Claude Sonnet 4. The architecture uses API Gateway, Lambda, S3, DynamoDB, and Bedrock.

---

## 2. AWS Services & Unit Pricing

| Service | Dimension | Unit Price |
|---------|-----------|------------|
| **Amazon Bedrock (Claude Sonnet 4)** | Input tokens | $3.00 per 1M tokens |
| **Amazon Bedrock (Claude Sonnet 4)** | Output tokens | $15.00 per 1M tokens |
| **AWS Lambda** | Requests | $0.20 per 1M requests |
| **AWS Lambda** | Compute (GB-second) | $0.0000166667 per GB-s |
| **Amazon API Gateway (REST)** | API calls | $3.50 per 1M requests |
| **Amazon S3** | Storage (Standard) | $0.023 per GB-month |
| **Amazon S3** | PUT requests | $0.005 per 1K requests |
| **Amazon S3** | GET requests | $0.0004 per 1K requests |
| **Amazon DynamoDB (On-Demand)** | Write request units | $0.625 per 1M WRUs |
| **Amazon DynamoDB (On-Demand)** | Read request units | $0.125 per 1M RRUs |

---

## 3. Usage Assumptions

### Per-Document Processing Assumptions

| Parameter | Value | Rationale |
|-----------|-------|-----------|
| Average document size | 500 KB | Mix of PDFs and images |
| Input tokens per Bedrock call | ~2,000 tokens | Document content + prompt |
| Output tokens per Bedrock call | ~500 tokens | JSON extraction / classification / summary |
| Bedrock calls per document | 3 | Extract + Classify + Summarize |
| Pipeline Lambda duration | 30 seconds | 3 sequential Bedrock calls |
| Pipeline Lambda memory | 512 MB (0.5 GB) | As specified in design |
| API Lambda duration | 200 ms | Simple CRUD operations |
| API Lambda memory | 128 MB (0.128 GB) | Default for API handler |
| API calls per document | 4 | POST upload + GET status polls + GET detail |
| DynamoDB writes per document | 4 | Initial record + 3 pipeline updates |
| DynamoDB reads per document | 3 | Status polls + detail view |

---

## 4. Cost Scenarios

### 4.1 Low Usage (100 documents/month)

| Service | Calculation | Monthly Cost |
|---------|-------------|-------------|
| **Bedrock Input** | 100 docs × 3 calls × 2,000 tokens = 600K tokens → 0.6M × $3.00 | $1.80 |
| **Bedrock Output** | 100 docs × 3 calls × 500 tokens = 150K tokens → 0.15M × $15.00 | $2.25 |
| **Lambda Requests** | 100 × (1 pipeline + 4 API) = 500 requests × $0.0000002 | $0.0001 |
| **Lambda Compute (Pipeline)** | 100 × 30s × 0.5 GB = 1,500 GB-s × $0.0000166667 | $0.03 |
| **Lambda Compute (API)** | 400 × 0.2s × 0.128 GB = 10.24 GB-s × $0.0000166667 | $0.0002 |
| **API Gateway** | 400 requests × $0.0000035 | $0.001 |
| **S3 Storage** | 100 × 500 KB = 50 MB = 0.05 GB × $0.023 | $0.001 |
| **S3 Requests** | 100 PUT + 100 GET = $0.0005 + $0.00004 | $0.001 |
| **DynamoDB Writes** | 400 WRUs × $0.000000625 | $0.0003 |
| **DynamoDB Reads** | 300 RRUs × $0.000000125 | $0.00004 |
| **TOTAL** | | **$4.08** |

### 4.2 Medium Usage (1,000 documents/month)

| Service | Calculation | Monthly Cost |
|---------|-------------|-------------|
| **Bedrock Input** | 1,000 × 3 × 2,000 = 6M tokens × $3.00/1M | $18.00 |
| **Bedrock Output** | 1,000 × 3 × 500 = 1.5M tokens × $15.00/1M | $22.50 |
| **Lambda Requests** | 5,000 requests × $0.0000002 | $0.001 |
| **Lambda Compute (Pipeline)** | 1,000 × 30s × 0.5 GB = 15,000 GB-s × $0.0000166667 | $0.25 |
| **Lambda Compute (API)** | 4,000 × 0.2s × 0.128 GB = 102.4 GB-s × $0.0000166667 | $0.002 |
| **API Gateway** | 4,000 × $0.0000035 | $0.014 |
| **S3 Storage** | 1,000 × 500 KB = 0.5 GB × $0.023 | $0.012 |
| **S3 Requests** | 1,000 PUT + 1,000 GET | $0.005 |
| **DynamoDB Writes** | 4,000 WRUs × $0.000000625 | $0.003 |
| **DynamoDB Reads** | 3,000 RRUs × $0.000000125 | $0.0004 |
| **TOTAL** | | **$40.79** |

### 4.3 High Usage (10,000 documents/month)

| Service | Calculation | Monthly Cost |
|---------|-------------|-------------|
| **Bedrock Input** | 10,000 × 3 × 2,000 = 60M tokens × $3.00/1M | $180.00 |
| **Bedrock Output** | 10,000 × 3 × 500 = 15M tokens × $15.00/1M | $225.00 |
| **Lambda Requests** | 50,000 requests × $0.0000002 | $0.01 |
| **Lambda Compute (Pipeline)** | 10,000 × 30s × 0.5 GB = 150,000 GB-s × $0.0000166667 | $2.50 |
| **Lambda Compute (API)** | 40,000 × 0.2s × 0.128 GB = 1,024 GB-s × $0.0000166667 | $0.02 |
| **API Gateway** | 40,000 × $0.0000035 | $0.14 |
| **S3 Storage** | 10,000 × 500 KB = 5 GB × $0.023 | $0.12 |
| **S3 Requests** | 10,000 PUT + 10,000 GET | $0.054 |
| **DynamoDB Writes** | 40,000 WRUs × $0.000000625 | $0.025 |
| **DynamoDB Reads** | 30,000 RRUs × $0.000000125 | $0.004 |
| **TOTAL** | | **$407.87** |

---

## 5. Cost Summary

| Scenario | Documents/Month | Monthly Cost | Cost per Document |
|----------|----------------|-------------|-------------------|
| Low | 100 | **$4.08** | $0.041 |
| Medium | 1,000 | **$40.79** | $0.041 |
| High | 10,000 | **$407.87** | $0.041 |

---

## 6. Cost Breakdown by Service (Medium Scenario)

| Service | Monthly Cost | % of Total |
|---------|-------------|-----------|
| Amazon Bedrock (Claude Sonnet 4) | $40.50 | 99.3% |
| AWS Lambda | $0.25 | 0.6% |
| API Gateway | $0.014 | <0.1% |
| Amazon S3 | $0.017 | <0.1% |
| Amazon DynamoDB | $0.003 | <0.1% |

**Key Insight:** Amazon Bedrock (Claude Sonnet 4) dominates the cost at ~99% of total spend. All other services are negligible.

---

## 7. Free Tier Considerations

The following AWS Free Tier benefits may reduce costs (first 12 months of new accounts):

| Service | Free Tier Allowance |
|---------|-------------------|
| AWS Lambda | 1M requests + 400,000 GB-seconds/month |
| Amazon S3 | 5 GB storage + 20,000 GET + 2,000 PUT requests |
| Amazon DynamoDB | 25 WCU + 25 RCU (provisioned) or 25 GB storage |
| API Gateway | 1M REST API calls/month for 12 months |
| Amazon Bedrock | No free tier for foundation model inference |

With Free Tier, the Low and Medium scenarios would effectively cost only the Bedrock charges (~$4.05 and ~$40.50 respectively).

---

## 8. Cost Optimization Recommendations

### Immediate Actions
1. **Optimize prompts** - Reduce input token count by using concise system prompts across the 3 pipeline tasks
2. **Combine Bedrock calls** - Consider merging classification and summarization into a single prompt to reduce from 3 to 2 Bedrock calls per document (potential ~33% Bedrock cost reduction)
3. **Use Claude 3.5 Haiku for classification** - Classification is a simpler task; using Haiku ($0.80/$4.00 per 1M input/output tokens) could reduce that step's cost by ~73%

### Best Practices
4. **S3 Lifecycle policies** - Archive or delete processed documents after retention period
5. **Monitor token usage** - Track actual input/output token counts via CloudWatch to refine estimates
6. **Batch processing** - For high-volume scenarios, consider Bedrock batch inference for additional savings

### Potential Savings with Haiku for Classification

| Scenario | Current Cost | Optimized (Haiku for classify) | Savings |
|----------|-------------|-------------------------------|---------|
| Low (100 docs) | $4.08 | $3.00 | 26% |
| Medium (1,000 docs) | $40.79 | $29.93 | 27% |
| High (10,000 docs) | $407.87 | $299.27 | 27% |

---

## 9. Assumptions & Exclusions

### Assumptions
- All pricing is On-Demand for US East (N. Virginia) region
- Claude Sonnet 4 model (`anthropic.claude-sonnet-4-20250514`) used for all 3 pipeline tasks
- Average document size of 500 KB (mix of single-page PDFs and images)
- ~2,000 input tokens per Bedrock call (document content encoded + prompt instructions)
- ~500 output tokens per Bedrock call (JSON key-value pairs, classification, summary)
- Pipeline Lambda runs ~30 seconds per document (3 sequential Bedrock API calls)
- DynamoDB uses PAY_PER_REQUEST billing mode as specified in design
- S3 storage accumulates monthly (no lifecycle deletion assumed)

### Exclusions
- Data transfer costs (minimal for this architecture)
- CloudWatch Logs storage and monitoring costs
- AWS CDK/CloudFormation deployment costs (free)
- Developer/operational costs
- Cost of running the React frontend locally
- Any future price changes by AWS
- Taxes and applicable fees

---

## 10. Data Sources

All pricing data retrieved from the AWS Price List API on March 15, 2026 for the US East (N. Virginia) region. Prices are subject to change. For the most current pricing, refer to the official AWS pricing pages.
