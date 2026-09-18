import { twMerge } from 'tailwind-merge';
/** Junta classes resolvendo conflitos do Tailwind (a classe passada por último vence). */
export const cn = (...classes: (string | false | null | undefined)[]) => twMerge(classes.filter(Boolean).join(' '));
