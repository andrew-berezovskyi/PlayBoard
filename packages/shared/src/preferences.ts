import { z } from 'zod';

export const preferencesSchema = z
  .object({
    sound: z.boolean().default(false),
    animations: z.boolean().default(true),
    board: z.enum(['classic', 'walnut', 'ocean', 'forest', 'slate', 'sand']).default('classic'),
    pieces: z.enum(['solid', 'outline']).default('solid'),
    cards: z.enum(['minimal', 'diagram']).default('minimal'),
    captureEffect: z.boolean().default(true),
    background: z.enum(['none', 'midnight', 'aurora', 'forest', 'sand', 'custom']).default('none'),
    glass: z.boolean().default(false),
    density: z.enum(['comfortable', 'compact']).default('comfortable'),
    coordinates: z.boolean().default(true),
    lastMove: z.boolean().default(true),
    showRatings: z.boolean().default(true),
    moveInput: z.enum(['both', 'click', 'drag']).default('both'),
    animationSpeed: z.enum(['slow', 'normal', 'fast']).default('normal'),
  })
  .strict();
export type Preferences = z.infer<typeof preferencesSchema>;
export const defaultPreferences: Preferences = preferencesSchema.parse({});
export function parsePreferences(value: unknown): Preferences {
  const parsed = preferencesSchema.safeParse(value);
  return parsed.success ? parsed.data : { ...defaultPreferences };
}
