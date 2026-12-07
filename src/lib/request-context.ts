import { AsyncLocalStorage } from 'async_hooks';
import { processState } from '@/lib/process-state';

export type RequestContext = { clientIp: string };

const storage = () => processState('requestContext', () => new AsyncLocalStorage<RequestContext>());

export const runWithRequestContext = <T>(ctx: RequestContext, fn: () => T): T => storage().run(ctx, fn);
export const getRequestContext = (): RequestContext | undefined => storage().getStore();
