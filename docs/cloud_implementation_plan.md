# Cloud Implementation Plan for Twitch Clipper

This document outlines the strategy to migrate the local Twitch Clipper tool to a scalable, cloud-native architecture.

## 1. Architecture Overview

```mermaid
graph TD
    User[User (Browser)] -->|Uploads/Requests| Frontend[Next.js App (Vercel/Amplify)]
    Frontend -->|API Call| API[Next.js API Routes / Server Actions]

    subgraph "Storage Layer"
        S3_Source[S3 Bucket (Source Videos)]
        S3_Clips[S3 Bucket (Generated Clips)]
        DB[(Database: PostgreSQL / DynamoDB)]
    end

    subgraph "Processing Layer"
        SQS[AWS SQS (Job Queue)]
        Worker[AWS Lambda / ECS Fargate (FFmpeg Worker)]
    end

    API -->|1. Upload Source| S3_Source
    API -->|2. Save Metadata| DB
    API -->|3. Dispatch Job| SQS

    SQS --> Worker
    Worker -->|4. Read Source| S3_Source
    Worker -->|5. Process (FFmpeg)| Worker
    Worker -->|6. Upload Clip| S3_Clips
    Worker -->|7. Update Status| DB

    Frontend -->|8. Poll Status / Get URL| DB
```

## 2. Implementation Steps

### Phase 1: Storage & Database (Foundation)

- **S3 Buckets**:
  - `twitch-clipper-source`: Lifecycle rule to delete after 24h.
  - `twitch-clipper-output`: Permanent storage for clips.
- **Database**:
  - Use **PostgreSQL** (e.g., Supabase/Neon) or **DynamoDB**.
  - **Table `Clips`**:
    - `id` (UUID)
    - `status` (PENDING, PROCESSING, COMPLETED, FAILED)
    - `sourceUrl` (S3 key or External URL)
    - `clipUrl` (S3 key)
    - `metadata` (JSON: timing, crops, overlays)
    - `createdAt`

### Phase 2: Asynchronous Processing (The Worker)

FFmpeg processing can take time and requires significant CPU/Memory.

- **Option A: AWS Lambda (Simpler, Cheaper for short clips)**
  - Use `ffmpeg-lambda-layer`.
  - Limitation: 15-minute timeout, limited disk space (/tmp 512MB-10GB).
  - Best for clips < 5 mins.
- **Option B: AWS ECS Fargate (Robust)**
  - Docker container with full FFmpeg.
  - Listens to SQS queue.
  - Scales up/down based on queue depth.
  - No timeout issues.

**Recommendation**: Start with **Lambda** for cost/simplicity. If clips exceed 10mins source processing, move to ECS.

### Phase 3: Frontend Integration

- **Upload**: Implement S3 Presigned URLs for direct browser-to-S3 upload (avoids server bottleneck).
- **Polling**: Frontend polls API for clip status (or use WebSockets/Supabase Realtime).
- **CDN**: Serve `twitch-clipper-output` via CloudFront for fast playback.

## 3. Immediate Next Steps (Local -> Cloud)

1.  **Configure AWS SDK**: Set up `AWS_ACCESS_KEY_ID` etc. in `.env.local`.
2.  **S3 Upload**: Modify `route.ts` to upload the generated file to S3 instead of saving to `public/clips`.
3.  **Server Actions**: Refactor API routes to Server Actions for better integration.

## 4. Hosting for Demo (Local Network)

To show colleagues on the same Wi-Fi:

1.  Find your local IP (e.g., `192.168.1.x`).
2.  Run: `npm run dev -- -H 0.0.0.0`
3.  Colleagues access: `http://192.168.1.x:3000`
