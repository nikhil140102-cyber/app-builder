import { createContext } from 'react';

/**
 * In Edit mode: a real sample row from the nearest Data list (or the list that opens this page),
 * so widgets show actual data instead of {{field}} placeholders while designing.
 */
export const EditRowContext = createContext<Record<string, unknown> | null>(null);
