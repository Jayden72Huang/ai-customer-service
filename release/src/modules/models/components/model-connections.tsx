"use client";
import {useEffect,useRef,useState} from 'react';
import {type ModelConnection} from '../contracts';
import {requestJson} from '@/shared/http/client';
import {Dialog} from '@/shared/ui/dialog';
import {Button} from '@/shared/ui/button';
import {InlineFeedback} from '@/shared/ui/feedback';
interface Data {connections:ModelConnection[];selected:string|null;writable:boolean}
export function ModelConnections({siteId,changed}:{siteId:string;changed:()=>Promise<void>}){
 const [open,setOpen]=useState(false),[data,setData]=useState<Data|null>(null),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[feedback,setFeedback]=useState('');
 const current=useRef(siteId);current.current=siteId;
 useEffect(()=>{setOpen(false);setData(null);setError('');setFeedback('');setBusy(false);},[siteId]);
 async function load(){setLoading(true);setError('');const target=siteId;try{const value=await requestJson<Data>('/api/models/connections?site_id='+encodeURIComponent(siteId),{cache:'no-store'});if(current.current===target)setData(value);}catch(e){if(current.current===target)setError(e instanceof Error?e.message:'无法读取模型连接。');}finally{if(current.current===target)setLoading(false);}}
 async function act(action:'select'|'revoke',connectionId:string){
  if(busy)return;
  setBusy(true);setError('');setFeedback('');
  const target=siteId;
  try{
   await requestJson('/api/models/connections',{method:'POST',redirect:'error',body:JSON.stringify({site_id:siteId,action,connection_id:connectionId})});
   if(current.current!==target)return;
   await load();await changed();
   if(current.current===target)setFeedback(action==='select'?'已选择用于后续修订的连接，当前线上版本未切换。':'连接已撤销。');
  }catch(e){if(current.current===target)setError(e instanceof Error?e.message:'操作失败，请重试。');}
  finally{if(current.current===target)setBusy(false);}
 }
 return <><Button type="button" variant="outline" onClick={()=>{setOpen(true);void load();}}>管理模型连接 / API Key</Button>{open&&<Dialog title="模型连接" close={()=>{setOpen(false);}} busy={busy}><div className="grid gap-6"><p className="text-xs leading-6 text-muted-foreground">请使用本企业自付费的模型账户。密钥仅在服务端加密保存，连接异常时停止调用。已批准版本继续使用原连接。</p>{loading&&<InlineFeedback busy>读取连接中…</InlineFeedback>}{error&&<InlineFeedback tone="danger">{error}</InlineFeedback>}{feedback&&<InlineFeedback tone="success">{feedback}</InlineFeedback>}{data&&!data.writable&&<InlineFeedback tone="warning">密钥加密尚未配置，暂时不能保存连接。</InlineFeedback>}
 <div className="divide-y divide-border">{data?.connections.map(c=><div key={c.id} className="py-4 text-sm"><strong>{c.name}</strong><p className="mt-1 text-xs text-muted-foreground">{c.provider} / {c.model}{c.model==='deepseek-v4-flash'?'（当前官方路由 V4.1-Flash-1214）':''} · {c.revoked_at?'已撤销':c.id===data.selected?'后续修订使用':'已保存'}</p>{!c.revoked_at&&<div className="mt-3 flex gap-2"><Button type="button" variant="outline" disabled={busy||c.id===data.selected} onClick={()=>void act('select',c.id)}>用于后续修订</Button><Button type="button" variant="ghost" disabled={busy} onClick={()=>void act('revoke',c.id)}>撤销</Button></div>}</div>)}</div>
 <div className="grid gap-4 border-t border-border pt-5">
  <h3 className="text-sm font-semibold">添加品牌自己的模型连接</h3>
  <p className="text-xs leading-6 text-muted-foreground">由企业管理员通过服务端连接接口配置本网站的专属密钥。完成后重新打开此面板选择连接。兼容名 deepseek-v4-flash 目前由官方路由至 V4.1-Flash-1214，原 V4-Flash 已退役。</p>
 </div></div></Dialog>}</>;
}
