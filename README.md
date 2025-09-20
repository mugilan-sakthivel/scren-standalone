This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## API: Triggering AWS Fargate Tasks

This project includes a Next.js API route at `POST /api/audits` that:

- Creates an audit record in the database with status "PROCESSING"
- Triggers an ECS Fargate task (your worker container) via `RunTask`
- Passes the `AUDIT_ID` environment variable to the worker
- The worker fetches all required details from the database using the audit ID

### Supported Video Sources

The worker supports direct video URLs for processing:

- **Direct Video URLs**: Standard HTTP/HTTPS video URLs (e.g., MP4, WebM, etc.)
  - Publicly accessible video files hosted on any web server
  - S3 bucket URLs (e.g., `https://bucket-name.s3.region.amazonaws.com/video.mp4`)
  - Any direct link to a video file that can be downloaded via HTTP GET

**Note**: The video URL must be publicly accessible without authentication. The worker will download the video file and process it for audio extraction and AI analysis.

Configure environment variables in `.env.local` (see `.env.example`):

```bash
# AWS & ECS
AWS_REGION=ap-south-1
ECS_CLUSTER_ARN=arn:aws:ecs:ap-south-1:123456789012:cluster/my-cluster
ECS_TASK_DEFINITION_ARN=arn:aws:ecs:ap-south-1:123456789012:task-definition/video-audit-worker:1
ECS_CONTAINER_NAME=app
ECS_SUBNET_IDS=subnet-abc,subnet-def
ECS_SECURITY_GROUP_IDS=sg-123456
ECS_ASSIGN_PUBLIC_IP=ENABLED

# Worker-specific
GEMINI_API_KEY=... # API key injected into Fargate task

# S3/R2
S3_BUCKET_NAME=my-audit-docs
S3_REGION=auto
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
```

On the UI, when you submit the form in the modal, it calls `/api/audits` and shows the item as Processing.

## Local Setup

1. Copy env example and fill values:

```bash
cp .env.example .env.local
```

2. Install deps and run:

```bash
npm install
npm run dev
```

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
