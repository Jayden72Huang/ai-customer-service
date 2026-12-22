import {HttpBodyError} from '@/shared/http/body';
import {OperationsError} from './contracts';
export const privateHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'Cookie'};
export function operationsFailure(error:unknown){const e=error as {code?:string};const known=error instanceof OperationsError||error instanceof HttpBodyError?error:e.code&&/^P0(400|404|409|422|429)$/.test(e.code)?new OperationsError(e.code==='P0404'?'Resource not found':'Operation rejected; refresh and check the current source or version',Number(e.code.slice(2))):new OperationsError('Support operations are unavailable. No success was confirmed.',503);return Response.json({error:known.message},{status:known.status,headers:privateHeaders});}
