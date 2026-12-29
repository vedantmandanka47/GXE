const { z } = require('zod');

// Regex for Team Code format: GCX- followed by 6 alphanumeric characters
const teamCodeRegex = /^GCX-[A-Za-z0-9]{6}$/i;

const createTeamSchema = z
  .object({
    name: z
      .string({ required_error: 'Team name is required' })
      .trim()
      .min(2, 'Team name must be at least 2 characters')
      .max(50, 'Team name must not exceed 50 characters')
  })
  .strict();

const joinTeamSchema = z
  .object({
    teamCode: z
      .string({ required_error: 'Team code is required' })
      .trim()
      .regex(teamCodeRegex, 'Invalid team code format. Expected format: GCX-XXXXXX')
      .transform((val) => val.toUpperCase())
  })
  .strict();

module.exports = {
  createTeamSchema,
  joinTeamSchema
};
