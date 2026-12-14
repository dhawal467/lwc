export interface SecurityHeader {
  key: string;
  value: string;
}

import { buildSecurityHeaders as buildHeadersMjs } from "./headers.mjs";

export function buildSecurityHeaders(): SecurityHeader[] {
  return buildHeadersMjs();
}
