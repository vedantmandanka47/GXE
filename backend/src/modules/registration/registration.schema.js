const { z } = require('zod');

// Phone regex allowing optional '+' prefix followed by 7 to 15 digits
const mobileRegex = /^\+?[0-9]{7,15}$/;

// Enrollment number regex allowing alphanumeric, hyphen, underscore, and slash
const enrollmentRegex = /^[A-Za-z0-9_\-\/]+$/;

const registrationFields = z
  .object({
    name: z
      .string({ required_error: 'Name is required' })
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(100, 'Name must not exceed 100 characters'),

    enrollmentNumber: z
      .string({ required_error: 'Enrollment number is required' })
      .trim()
      .min(3, 'Enrollment number must be at least 3 characters')
      .max(50, 'Enrollment number must not exceed 50 characters')
      .regex(enrollmentRegex, 'Enrollment number contains invalid characters'),

    mobileNumber: z
      .string({ required_error: 'Mobile number is required' })
      .trim()
      .min(7, 'Mobile number must be at least 7 digits')
      .max(15, 'Mobile number must not exceed 15 digits')
      .regex(mobileRegex, 'Invalid mobile number format'),

    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .email('Invalid email format')
      .max(255, 'Email must not exceed 255 characters'),

    college: z
      .string({ required_error: 'College is required' })
      .trim()
      .min(2, 'College name must be at least 2 characters')
      .max(200, 'College name must not exceed 200 characters'),

    branch: z
      .string({ required_error: 'Branch is required' })
      .trim()
      .min(2, 'Branch name must be at least 2 characters')
      .max(100, 'Branch name must not exceed 100 characters'),

    university: z
      .string({ required_error: 'University is required' })
      .trim()
      .min(2, 'University name must be at least 2 characters')
      .max(200, 'University name must not exceed 200 characters'),

    state: z
      .string({ required_error: 'State is required' })
      .trim()
      .min(2, 'State must be at least 2 characters')
      .max(100, 'State must not exceed 100 characters'),

    city: z
      .string({ required_error: 'City is required' })
      .trim()
      .min(2, 'City must be at least 2 characters')
      .max(100, 'City must not exceed 100 characters'),

    instituteIdCardPath: z
      .string()
      .trim()
      .min(3, 'Institute ID card path must be at least 3 characters')
      .max(500, 'Institute ID card path must not exceed 500 characters')
      .optional(),

    // Backward compatibility for existing payloads/tests
    instituteIdCard: z
      .string()
      .trim()
      .min(3, 'Institute ID card path must be at least 3 characters')
      .max(500, 'Institute ID card path must not exceed 500 characters')
      .optional(),

    // Optional team selection at registration time
    teamRole: z
      .enum(['LEADER', 'MEMBER'], {
        errorMap: () => ({ message: 'Team role must be either LEADER or MEMBER' })
      })
      .optional(),

    teamName: z
      .string()
      .trim()
      .min(2, 'Team name must be at least 2 characters')
      .max(50, 'Team name must not exceed 50 characters')
      .optional(),

    teamCode: z
      .string()
      .trim()
      .regex(/^GCX-[A-Za-z0-9]{6}$/i, 'Invalid team code format. Expected format: GCX-XXXXXX')
      .transform((val) => val.toUpperCase())
      .optional()
  })
  .strict();

const registrationSchema = registrationFields
  .superRefine((data, ctx) => {
    const cardPath = (data.instituteIdCardPath || data.instituteIdCard || '').trim();
    if (cardPath && cardPath.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Institute ID card path must be at least 3 characters',
        path: ['instituteIdCardPath']
      });
    }

    if (data.teamRole === 'LEADER') {
      if (!data.teamName || data.teamName.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Team name is required when registering as a team leader',
          path: ['teamName']
        });
      }
      if (data.teamCode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Team code must not be provided when registering as a team leader',
          path: ['teamCode']
        });
      }
    } else if (data.teamRole === 'MEMBER') {
      if (!data.teamCode || data.teamCode.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Team code is required when registering as a team member',
          path: ['teamCode']
        });
      }
      if (data.teamName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Team name must not be provided when registering as a team member',
          path: ['teamName']
        });
      }
    } else {
      if (data.teamName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Team name must not be provided when no team role is selected',
          path: ['teamName']
        });
      }
      if (data.teamCode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Team code must not be provided when no team role is selected',
          path: ['teamCode']
        });
      }
    }
  })
  .transform((data) => ({
    ...data,
    instituteIdCardPath: data.instituteIdCardPath || data.instituteIdCard || 'pending-upload'
  }));

module.exports = {
  registrationSchema, registrationFields
};
