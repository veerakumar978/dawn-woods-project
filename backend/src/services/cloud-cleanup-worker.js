const MAX_BACKOFF_MS = 24 * 60 * 60 * 1000;

function createCloudCleanupWorker({
  cleanupJobModel,
  imageService,
  now = () => new Date(),
  logger = console,
}) {
  let processing = false;

  async function processPending(limit = 50) {
    if (processing) return 0;
    processing = true;
    try {
      const jobs = await cleanupJobModel.find({
        nextAttemptAt: { $lte: now() },
      }).sort({ createdAt: 1 }).limit(limit);

      for (const job of jobs) {
        try {
          await imageService.deleteImage(job.publicId);
          await cleanupJobModel.deleteOne({ _id: job._id });
        } catch {
          const attempts = job.attempts + 1;
          const delay = Math.min(
            MAX_BACKOFF_MS,
            1000 * (2 ** Math.min(attempts, 16)),
          );
          await cleanupJobModel.updateOne(
            { _id: job._id },
            {
              $set: {
                attempts,
                nextAttemptAt: new Date(now().getTime() + delay),
              },
            },
          );
          logger.error('Cloudinary cleanup failed; provider details redacted.');
        }
      }
      return jobs.length;
    } finally {
      processing = false;
    }
  }

  return { processPending };
}

module.exports = { createCloudCleanupWorker };
