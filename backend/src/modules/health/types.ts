export const COMPONENT_STATUSES = ['up', 'down', 'not_configured'] as const;
export type ComponentStatus = (typeof COMPONENT_STATUSES)[number];

export const OVERALL_STATUSES = ['ok', 'degraded', 'down'] as const;
export type OverallStatus = (typeof OVERALL_STATUSES)[number];
