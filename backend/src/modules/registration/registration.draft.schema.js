const { z } = require('zod');

// Draft persistence deliberately mirrors the registration field names so the
// wizard can hydrate its form state directly. Every field is optional: a draft
// is partial, in-progress, and must never be blocked by full registration rules.
// Full business validation still runs in registration.schema.js at submit time.
const draftSchema = z
  .object({
    name: z.string().trim().max(100).optional(),
    email: z.string().trim().max(255).optional(),
    mobileNumber: z.string().trim().max(15).optional(),
    college: z.string().trim().max(200).optional(),
    branch: z.string().trim().max(100).optional(),
    university: z.string().trim().max(200).optional(),
    state: z.string().trim().max(100).optional(),
    city: z.string().trim().max(100).optional(),
    enrollmentNumber: z.string().trim().max(50).optional(),
    teamRole: z.enum(['LEADER', 'MEMBER']).optional(),
    teamName: z.string().trim().max(50).optional(),
    teamCode: z.string().trim().max(50).optional()
  })
  .strict();

module.exports = {
  draftSchema
};
