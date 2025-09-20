# Video Audit Worker - AWS Fargate Container

A lightweight Docker container optimized for AWS Fargate deployment. Designed for single-task video/audio processing with FFmpeg and Node.js 24. Each container instance processes one video or call at a time before terminating.

## Features

- **Fargate Optimized**: Designed for AWS Fargate's ephemeral, single-task model
- **Lightweight**: Alpine Linux base for minimal footprint and fast startup
- **FFmpeg**: Full FFmpeg installation for video/audio processing
- **Node.js 24**: Latest LTS for modern JavaScript features
- **AWS Integration**: Built-in AWS SDK for S3 and other services
- **Single Task**: Processes one video per container instance

## Architecture

```
AWS Lambda/API Gateway → SQS → Fargate Task → S3
                         ↓
                    [Video Processing]
                         ↓
                    S3 Output Bucket
```

## Container Specifications

- **Base**: `node:24-alpine`
- **Size**: ~150MB (optimized for fast cold starts)
- **Memory**: 512MB - 1GB (configurable)
- **CPU**: 0.25 - 0.5 vCPU (configurable)
- **Execution**: Single task, then terminate

## Quick Start

### Local Testing

```bash
# Clone and navigate to worker directory
cd worker

# Build the image
docker build -t video-audit-worker .

# Test locally with sample video
mkdir -p test-output
# Copy and edit env
cp .env.example .env
# Fill AUDIT_ID, GOOGLE_API_KEY, DATABASE_URL, and S3/R2 settings if you use supporting docs

# Run (will process once and exit)
docker compose up --build
```

### AWS Deployment

## Database (Prisma) Setup

Prisma client is generated during Docker build. Ensure your DB already has the required tables/migrations applied from the main app. For local dev outside Docker:

```bash
npm install
npx prisma generate
```

1. **Build and push to ECR:**

   ```bash
   # Build for AWS
   docker build -t video-audit-worker .

   # Tag for ECR
   ```

# Authenticate to ECR (example for ap-south-1)

aws ecr get-login-password --region ap-south-1 | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com

# Create repository if not exists

aws ecr describe-repositories --repository-names video-audit-worker || \
 aws ecr create-repository --repository-name video-audit-worker

# Tag and push

docker tag video-audit-worker:latest <ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com/video-audit-worker:latest

# Push to ECR

docker push <ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com/video-audit-worker:latest

````

2. **Create Fargate Task Definition** (see AWS deployment section)

## Environment Variables

Set these in your Task Definition or `.env` for local runs:

```bash
# Required
AUDIT_ID=the_audit_id_to_process
GOOGLE_API_KEY=your_gemini_api_key
DATABASE_URL=postgresql://user:password@host:5432/dbname?schema=public

# Optional (required only if using supporting docs stored in S3/R2)
S3_BUCKET_NAME=your-r2-bucket-name
S3_REGION=auto
S3_ACCESS_KEY_ID=your_r2_access_key_id
S3_SECRET_ACCESS_KEY=your_r2_secret_access_key
S3_ENDPOINT=https://your-account-id.r2.cloudflarestorage.com
````

## S3/R2 Integration for Supporting Documents

The worker now supports downloading supporting documents from Cloudflare R2 (S3-compatible storage) for enhanced evaluation and auditing:

### S3/R2 Configuration

```bash
# S3/R2 Bucket Configuration
S3_BUCKET_NAME=your-r2-bucket-name
S3_REGION=auto  # Use 'auto' for R2
S3_ACCESS_KEY_ID=your_r2_access_key_id
S3_SECRET_ACCESS_KEY=your_r2_secret_access_key
S3_ENDPOINT=https://your-account-id.r2.cloudflarestorage.com

# Supporting Documents (TXT files in S3/R2)
SUPPORTING_DOCUMENTS=sales-script.txt,product-guide.txt,faq.txt
```

### How It Works

1. **Document Download**: Worker downloads supporting documents from R2/S3 bucket
2. **Content Extraction**: Uses Gemini AI to extract text content from PDFs, DOCX, and TXT files
3. **Evaluation Enhancement**: Evaluation process considers both call content and supporting documents
4. **Content Alignment**: AI evaluates how well the call aligns with provided documentation

### Supported Document Types

- TXT files only: `.txt` files (read directly for maximum efficiency and cost savings)

### Performance Optimization

- **Direct Reading**: TXT files are read directly without any AI processing
- **Instant Processing**: No API calls or waiting for AI responses
- **Cost Effective**: Zero AI tokens used for plain text processing
- **High Reliability**: Direct file reading is 100% accurate for text content

### Example Usage

```bash
# Copy example env and set values for local run
cp .env.example .env
# Edit .env to fill GOOGLE_API_KEY, VIDEO_URL, and S3/R2 values

# Run the worker locally
npm install
npm start
```

The evaluation will now include analysis of how well the call content aligns with your supporting documentation.

## Expected Input/Output

### Input (via S3 or volume mount)

- Video file path or S3 object key
- Processing parameters (timestamps, quality settings)
- Output specifications

### Output (to S3 or volume mount)

- Screenshots/thumbnails
- Processed video segments
- Audit metadata
- Processing logs

## FFmpeg Capabilities

Common operations for video audit:

```bash
# Extract screenshot at specific time
ffmpeg -i input.mp4 -ss 00:01:30 -vframes 1 -q:v 2 output.jpg

# Extract multiple screenshots
ffmpeg -i input.mp4 -vf fps=1/10 -q:v 2 output_%04d.jpg

# Get video metadata
ffmpeg -i input.mp4 -f ffmetadata metadata.txt
```

## Sample Application Structure

Create `index.js` for single-task processing:

```javascript
const AWS = require("aws-sdk");
const ffmpeg = require("fluent-ffmpeg");
const { v4: uuidv4 } = require("uuid");

const s3 = new AWS.S3();

async function processVideo() {
  try {
    // 1. Download video from S3
    const videoKey = process.env.INPUT_VIDEO_KEY;
    const inputBucket = process.env.INPUT_S3_BUCKET;

    // 2. Process video with FFmpeg
    // 3. Upload results to S3
    // 4. Clean up and exit

    console.log("Task completed successfully");
    process.exit(0);
  } catch (error) {
    console.error("Task failed:", error);
    process.exit(1);
  }
}

// Start processing
processVideo();
```

## AWS Fargate Task Definition

Sample task definition for AWS Fargate:

```json
{
  "family": "video-audit-worker",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "512",
  "memory": "1024",
  "executionRoleArn": "arn:aws:iam::ACCOUNT:role/ecsTaskExecutionRole",
  "taskRoleArn": "arn:aws:iam::ACCOUNT:role/videoAuditTaskRole",
  "containerDefinitions": [
    {
      "name": "video-audit-worker",
      "image": "<ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com/video-audit-worker:latest",
      "essential": true,
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/video-audit-worker",
          "awslogs-region": "ap-south-1",
          "awslogs-stream-prefix": "ecs"
        }
      },
      "environment": [
        { "name": "NODE_ENV", "value": "production" },
        { "name": "AUDIT_ID", "value": "<audit-id>" },
        {
          "name": "GOOGLE_API_KEY",
          "value": "/aws/secretsmanager/path/or-plain-key"
        },
        {
          "name": "DATABASE_URL",
          "value": "/aws/secretsmanager/path/or-plain-url"
        },
        { "name": "S3_BUCKET_NAME", "value": "your-r2-bucket-name" },
        { "name": "S3_REGION", "value": "auto" },
        {
          "name": "S3_ENDPOINT",
          "value": "https://your-account-id.r2.cloudflarestorage.com"
        }
      ]
    }
  ]
}
```

## Cost Optimization

For AWS Fargate:

1. **Use Spot capacity** when possible
2. **Right-size resources** based on video complexity
3. **Implement timeout** to prevent runaway tasks
4. **Use ARM64** instances if compatible (Graviton2)

## Monitoring

- **CloudWatch Logs**: Container stdout/stderr
- **CloudWatch Metrics**: Task duration, memory usage
- **X-Ray Tracing**: For detailed performance analysis

## Security

- **IAM Roles**: Least privilege access to S3 and other services
- **VPC**: Run in private subnets
- **Secrets**: Use AWS Secrets Manager for sensitive data
- **Non-root**: Container runs as user 1001

## Troubleshooting

### Common Issues

1. **Task timeout**:
   - Increase task timeout in Fargate configuration
   - Optimize FFmpeg commands for faster processing

2. **Memory issues**:
   - Increase memory allocation in task definition
   - Process videos in chunks for large files

3. **S3 access**:
   - Verify IAM permissions
   - Check bucket policies and CORS settings

### Debugging

```bash
# Local debugging
docker run -it --entrypoint /bin/sh video-audit-worker

# Check FFmpeg
ffmpeg -version

# Test AWS credentials
aws sts get-caller-identity
```

## Performance Guidelines

- **Cold start**: ~2-5 seconds for container startup
- **Processing**: Varies by video size and complexity
- **Cleanup**: Always clean up temporary files before exit
- **Timeout**: Set appropriate task timeout (default: 5 minutes)

## License

This Docker configuration is provided as-is for the video audit worker project.
