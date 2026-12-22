"use client";
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Button} from './button';
export function Dialog({title,close,children,busy=false}:{title:string;close:()=>void;children:ReactNode;busy?:boolean}){
 const [mounted,setMounted]=useState(false),ref=useRef<HTMLDialogElement>(null),initial=useRef<HTMLElement|null>(null);
 useEffect(()=>setMounted(true),[]);
 useEffect(()=>{if(!mounted)return;initial.current=document.activeElement as HTMLElement;const element=ref.current;element?.showModal();return()=>{element?.close();if(initial.current?.isConnected)initial.current.focus();};},[mounted]);
 if(!mounted)return null;
 return createPortal(<dialog ref={ref} aria-label={title} onCancel={event=>{event.preventDefault();if(!busy)close();}} className="m-auto max-h-[90dvh] w-[min(640px,calc(100vw-32px))] overflow-y-auto rounded-xl border border-border bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/70"><header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-background px-6 py-4"><h2 className="text-lg font-semibold">{title}</h2><Button type="button" variant="ghost" size="icon" aria-label="关闭弹窗" disabled={busy} onClick={close}>×</Button></header><div className="p-6">{children}</div></dialog>,document.body);
}
