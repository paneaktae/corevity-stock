import { z } from 'zod';
export const stages = [
  'survey',
  'layout',
  'equipment',
  'quote',
  'deposit',
  'preparation',
  'shipping',
  'installation',
  'acceptance',
  'balance',
  'warranty',
] as const;
export const stageUpdate = z
  .object({
    version: z.number().int().nonnegative(),
    stage: z.enum(stages),
    status: z.enum(['pending', 'active', 'blocked', 'done']),
    owner: z.string().trim().max(100),
    due: z.union([z.literal(''), z.iso.date()]),
    note: z.string().trim().max(1000),
  })
  .strict();
export type Stage = (typeof stages)[number];
export type Task = Omit<z.infer<typeof stageUpdate>, 'stage' | 'version'> & {
  updatedAt: string;
  updatedBy: string;
};
export type Project = Partial<Record<Stage, Task>>;
export function completed(project: Project) {
  return stages.filter((key) => project[key]?.status === 'done').length;
}
