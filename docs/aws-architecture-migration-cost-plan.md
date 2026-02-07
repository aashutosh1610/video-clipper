# Twitch Clipper: AWS Reference Architecture, Migration Plan, and Cost Model

Date: February 7, 2026  
Region baseline for estimates: `us-east-1` (N. Virginia), with MediaConvert rates modeled from AWS `us-east-2` example tiers where explicitly published.

## 1) Concrete AWS Reference Architecture

```mermaid
flowchart LR
    USER["Web or Mobile User"] --> AMPLIFY["Amplify Hosting Frontend"]
    AMPLIFY --> WAF["AWS WAF"]
    WAF --> API["Clip API on ECS Fargate"]

    API --> AUTH["Cognito JWT"]
    API --> JOBS["DynamoDB Jobs Table"]
    API --> QUEUE["SQS Standard Queue"]

    QUEUE --> WORKER["Fargate Worker with FFmpeg"]
    WORKER --> S3IN["S3 Input Bucket"]
    WORKER --> S3OUT["S3 Clips Bucket"]
    WORKER --> JOBS

    QUEUE --> ROUTER["Job Router"]
    ROUTER --> MC["AWS Elemental MediaConvert"]
    MC --> S3OUT

    S3OUT --> CF["CloudFront CDN"]
    CF --> USER

    EVENTS["EventBridge and CloudWatch Alarms"] --> API
    EVENTS --> WORKER
    EVENTS --> MC

    LOGS["CloudWatch Logs and Metrics"] --> EVENTS
```

## Design Notes

- Keep clipping asynchronous: API writes job metadata to DynamoDB + SQS, then returns `jobId`.
- Workers pull jobs and process with one of two backends:
  - `Fargate FFmpeg` for custom overlays/crops/live-edge behavior.
  - `MediaConvert` for high-scale VOD transcode pipelines from S3.
- Store clips in S3, deliver through CloudFront.
- Never keep clips on local disk in the web container.
- Add per-user quotas and rate limits at API edge.

## When to Use Which Backend

- Use `MediaConvert` when input is in S3 and workflows are standard VOD transcodes.
- Use `Fargate FFmpeg` when you need custom runtime overlays, dynamic emoji/text composition, or non-standard live clipping.
- In production, a hybrid is common: Fargate pre-processing + MediaConvert final renditions.

## 2) Phased Migration Plan (MVP -> Beta -> 10k)

## Phase 0: Current State (Local)

- Current behavior: direct API -> inline ffmpeg -> local `public/clips`.
- Risk: non-scalable, no queue/backpressure, no durable shared output.

## Phase 1: MVP on AWS (2-4 weeks)

Goal: ship first cloud version safely.

- Frontend on Amplify Hosting.
- Backend on ECS Fargate (single service) with SQS queue + worker pool.
- S3 clip storage + CloudFront delivery.
- DynamoDB `jobs` table for state (`queued`, `running`, `done`, `failed`).
- Keep current ffmpeg logic, move output/temp to S3 + `/tmp`.
- Add authentication and hard per-user clip limits.
- Add alarms: queue age, worker failures, 5xx rate, clip latency P95.

Exit criteria:

- P95 clip completion < 90s for 30s clips.
- No data loss under worker restarts.
- Retries + idempotency key implemented.

## Phase 2: Beta (5-20x traffic, 4-8 weeks)

Goal: operate reliably under sustained real traffic.

- Split API and workers into separate ECS services.
- Autoscale workers based on SQS queue depth and oldest message age.
- Introduce MediaConvert path for S3-based VOD jobs.
- Add signed CloudFront URLs/cookies for clip access if needed.
- Add abuse controls:
  - per-IP and per-user rate limits
  - clip duration caps
  - file size and URL allowlists
- Add canary jobs every 5 minutes to verify clip pipeline health.

Exit criteria:

- Error rate < 1%.
- Backlog drains to steady-state within target window.
- Cost per finished clip tracked and stable.

## Phase 3: 10k-User Scale (production hardening, 8-12 weeks)

Goal: predictable cost and latency at high concurrency.

- Multi-AZ ECS services and isolated worker task definitions by job type.
- Priority queues:
  - `interactive` (fast user clips)
  - `batch` (backfill/reprocess)
- Optional split by workload:
  - Fargate for custom clips
  - MediaConvert for bulk VOD
- Observability and operations:
  - SLO dashboards
  - dead-letter queues
  - replay tooling
  - anomaly alerts
- Cost controls:
  - Budgets and anomaly detection
  - monthly retention/lifecycle policies for clips
  - CloudFront cache policies tuned for hot clip reuse

Exit criteria:

- Sustained load test with target traffic profile passes.
- P99 completion and failure budgets met.
- Documented incident runbooks + game days completed.

## 3) First-Pass Monthly Cost Model (with assumptions)

All numbers below are planning estimates only. Final values should be validated in AWS Pricing Calculator with your exact region, codecs, bitrate ladder, retention, and traffic distribution.

## Pricing Inputs Used

- Amplify Hosting:
  - build minutes `$0.01/min` (standard)
  - data served `$0.15/GB`
  - SSR request count `$0.30 / 1M`
  - SSR duration `$0.20 / GB-hour`
- CloudFront pay-as-you-go (US/CA/MX):
  - first `1 TB` free
  - next `9 TB` at `$0.085/GB`
  - next `40 TB` at `$0.080/GB`
  - request pricing after first free tier also applies
- Fargate Linux/x86:
  - vCPU: `$0.000011244 / vCPU-second`
  - memory: `$0.000001235 / GB-second`
- DynamoDB on-demand (standard table class example rates):
  - writes: `$0.625 / 1M`
  - reads: `$0.125 / 1M`
  - storage: `$0.25/GB-month` (first 25GB free in standard free tier context)
- MediaConvert normalized-minute rates from published examples:
  - Basic: first `100k` at `$0.0075/min`
  - Basic: next `900k` at `$0.0053/min`
  - Professional: first `50k` at `$0.0120/min`

## Workload Assumptions

- Clip profile: 30-second output, 1080p AVC, single rendition.
- MediaConvert normalized multiplier for HD AVC single-pass: `2x`.
- Normalized minutes per clip: `0.5 min * 2 = 1 normalized minute`.
- Average clip size: `15 MB`.
- Average views per clip: `3`.
- Retention window: `30 days`.

## Formula Cheatsheet

- `clips_per_month = clips_per_day * 30`
- `normalized_minutes = clips_per_month * clip_minutes * multiplier * renditions`
- `mediaconvert_cost = tiered_rate(normalized_minutes)`
- `fargate_clip_cost = clip_runtime_seconds * (vcpu * 0.000011244 + mem_gb * 0.000001235)`
- `s3_storage_gb = clips_per_month * clip_size_mb / 1024`
- `cdn_egress_gb = clips_per_month * views_per_clip * clip_size_mb / 1024`

## Scenario Estimates

| Scenario | Assumptions | Estimated Monthly Cost |
|---|---|---|
| MVP | 100 clips/day (3,000/mo), 500 GB web traffic, low queue depth | `$80 - $250` |
| Beta | 1,000 clips/day (30,000/mo), ~1.3 TB clip egress, autoscaling workers | `$500 - $2,000` |
| 10k-scale clipping | 3,000 clips/day (90,000/mo), ~4 TB clip egress, hybrid workers | `$1,500 - $6,000` |

## Cost Breakdown Example (10k-scale clipping scenario)

- Transcoding:
  - MediaConvert Basic: `~90,000 normalized min * $0.0075 ~= $675` (before higher-tier discounts or extra renditions)
  - Fargate-only alternative for clip workers can be lower compute cost per clip, but total depends on always-on services, retries, and orchestration overhead.
- Delivery + storage:
  - CloudFront data out is usually the largest line item after compute.
  - S3 storage grows with retention period and clip size.
- Platform overhead:
  - Amplify, ALB/API, logs, NAT/VPC egress patterns, and security services can materially add to total.

## Important Scale Caveat

If you also host full live stream viewing traffic (not just clips), CDN egress dominates cost quickly.  
Example: `10,000 users * 1 hour/day * 3 Mbps` is roughly `~405 TB/month` of video delivery, which is an entirely different cost tier than clip-only distribution.

## Recommendation for Your Next Step

Build a small calculator sheet with these inputs as variables:

- `clips/day`, `avg clip seconds`, `renditions`, `views/clip`
- `clip MB`, `retention days`
- `% jobs on MediaConvert` vs `% jobs on Fargate`
- `region`

Then run three environments (`dev`, `beta`, `prod`) through AWS Pricing Calculator and compare against this first-pass model.

## Sources

- AWS Amplify pricing: https://aws.amazon.com/amplify/pricing/
- CloudFront pay-as-you-go pricing: https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/
- AWS Fargate pricing: https://aws.amazon.com/fargate/pricing/
- MediaConvert pricing: https://aws.amazon.com/mediaconvert/pricing/
- DynamoDB on-demand pricing: https://aws.amazon.com/dynamodb/pricing/on-demand/
- Amazon SQS pricing: https://aws.amazon.com/sqs/pricing/
- Amazon S3 pricing: https://aws.amazon.com/s3/pricing/
