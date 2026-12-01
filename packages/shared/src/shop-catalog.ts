import { z } from 'zod';

export type Language = 'uk' | 'en';
export const categorySchema = z.enum(['sets', 'boards', 'accessories', 'merch']);
export type Category = z.infer<typeof categorySchema>;
const localizedText = z
  .object({ uk: z.string().min(1).max(1000), en: z.string().min(1).max(1000) })
  .strict();
export const productSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]{0,29}$/),
    category: categorySchema,
    price: z.number().int().min(1).max(1000000),
    name: localizedText,
    description: localizedText,
    image: z.string().regex(/^\/shop\/[a-z0-9-]+\.(webp|svg|png|jpg)$/),
    game: z.enum(['chess', 'checkers', 'wayline', 'poker']).optional(),
  })
  .strict();
export type Product = z.infer<typeof productSchema>;
export const catalogSchema = z.object({ products: z.array(productSchema).max(1000) }).strict();
