import { Injectable } from '@nestjs/common';
import { searchPolicies } from './lib/search-policies';
import { POLICIES } from './policies';
import type { Policy } from './types';

@Injectable()
export class KnowledgeService {
  list(): readonly Policy[] {
    return POLICIES;
  }

  search(query: string, limit = 3): Policy[] {
    return searchPolicies(POLICIES, query, limit);
  }
}
