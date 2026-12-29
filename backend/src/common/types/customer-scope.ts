/**
 * Whose records may be read. Domain services require it for every customer read, so
 * another customer's record is indistinguishable from one that does not exist.
 */
export interface CustomerScope {
  workspaceId: string;
  customerId: string;
}
