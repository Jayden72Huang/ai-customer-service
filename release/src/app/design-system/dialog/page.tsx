"use client";
import {useState} from 'react';
import {Dialog} from '@/shared/ui/dialog';
import {Button} from '@/shared/ui/button';
import {InlineFeedback} from '@/shared/ui/feedback';
export default function DialogExample(){const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);return <main className="mx-auto max-w-2xl px-6 py-12"><h1 className="mb-5 text-2xl font-semibold">共享弹窗 · 交互样例</h1><p className="mb-6 text-sm leading-7 text-muted-foreground">原生模态、键盘限制在弹窗内、Escape关闭与触发按钮焦点恢复；忙碌时禁用关闭，任务结束后可继续。此页不执行真实业务。</p><Button onClick={()=>setOpen(true)}>打开样例</Button>{open&&<Dialog title="检查任务状态" close={()=>setOpen(false)} busy={busy}><div className="grid gap-4"><InlineFeedback busy={busy} tone={error?'danger':'neutral'}>{error?'示例失败状态，可重试并保留输入。':busy?'示例处理中…':'准备就绪。'}</InlineFeedback><Button variant="outline" onClick={()=>setBusy(!busy)}>{busy?'结束忙碌状态':'演示忙碌状态'}</Button><Button variant="outline" disabled={busy} onClick={()=>setError(!error)}>切换错误状态</Button><Button disabled={busy} onClick={()=>setOpen(false)}>完成并关闭</Button></div></Dialog>}</main>}
