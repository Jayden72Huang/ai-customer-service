"use strict";(()=>{function c(o){return String(o??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function x(o){if(typeof o!="string")return null;try{let l=new URL(o);return l.protocol==="https:"&&!l.username&&!l.password?l.toString():null}catch{return null}}var h=class{constructor(){this.decoder=new TextDecoder;this.pending="";this.size=0}push(l){if(this.size+=l.length,this.size>1024*1024)throw Error("The assistant response exceeded its limit");return this.read(this.decoder.decode(l,{stream:!0}),!1)}finish(){return this.read(this.decoder.decode(),!0)}read(l,t){this.pending+=l;let e=this.pending.split(`
`);this.pending=t?"":e.pop()||"";let s="";for(let n of e){let i=n.replace(/\r$/,"");if(!i||!i.startsWith("0:"))continue;let r=JSON.parse(i.slice(2));if(typeof r!="string")throw Error("Invalid assistant text frame");s+=r}return s}};function f(o){return o===429?"This assistant has reached its hourly message limit. Please try later or contact the brand team.":o===413||o===400?"Please shorten your message to 2,000 characters and try again.":"Sorry, the assistant is temporarily unavailable. You can still receive human replies in this conversation."}var y=class extends HTMLElement{constructor(){super();this.config=null;this.apiKey="";this.apiBase="";this.conversationId=null;this.visitorId="";this.messages=[];this.isOpen=!1;this.isLoading=!1;this.replyTimer=null;this.replyRequest=null;this.replyCursor=null;this.humanMessageIds=new Set;this.replyGeneration=0;this.answerRequest=null;this.shadow=this.attachShadow({mode:"open"}),this.visitorId=this.getOrCreateVisitorId()}disconnectedCallback(){this.stopReplyPoll(),this.answerRequest?.abort(),this.answerRequest=null}stopReplyPoll(){this.replyGeneration++,this.replyTimer&&clearTimeout(this.replyTimer),this.replyTimer=null,this.replyRequest?.abort(),this.replyRequest=null}scheduleReplyPoll(){if(this.stopReplyPoll(),!this.isOpen||!this.conversationId||!this.isConnected)return;let t=this.replyGeneration;this.replyTimer=setTimeout(()=>{t===this.replyGeneration&&this.readHumanReplies()},6e3)}async readHumanReplies(){this.stopReplyPoll();let t=this.replyGeneration;if(!this.isOpen||!this.conversationId||!this.isConnected)return;let e=new AbortController;this.replyRequest=e;let s=setTimeout(()=>e.abort(),8e3);try{let n=await fetch(`${this.apiBase}/api/chat/messages`,{method:"POST",credentials:"omit",signal:e.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({api_key:this.apiKey,conversation_id:this.conversationId,visitor_id:this.visitorId,after:this.replyCursor})});if(!n.ok)return;let i=await n.json();if(e.signal.aborted||t!==this.replyGeneration||!this.isOpen||!this.isConnected||!Array.isArray(i.messages)||i.messages.length>50)return;for(let r of i.messages)typeof r.id!="string"||r.role!=="admin"||typeof r.content!="string"||r.content.length>4e3||this.humanMessageIds.has(r.id)||(this.addMessage("admin",r.content),this.humanMessageIds.add(r.id));i.after&&typeof i.after.id=="string"&&typeof i.after.created_at=="string"&&(this.replyCursor=i.after)}catch{}finally{clearTimeout(s),t===this.replyGeneration&&(this.replyRequest=null,this.scheduleReplyPoll())}}async connectedCallback(){let t=document.querySelector('script[data-api-key][src*="widget"]');if(this.apiKey=this.getAttribute("data-api-key")||t?.getAttribute("data-api-key")||"",this.apiBase=this.getAttribute("data-api-base")||t?.src.replace(/\/widget\.js.*$/,"")||window.location.origin,!this.apiKey){console.error("[AI CS Widget] Missing data-api-key attribute");return}await this.fetchConfig(),this.render()}getOrCreateVisitorId(){let t="ai_cs_visitor_id",e=null;try{e=localStorage.getItem(t)}catch{}if(!e){e="v_"+crypto.randomUUID();try{localStorage.setItem(t,e)}catch{}}return e}async fetchConfig(){try{let t=await fetch(`${this.apiBase}/api/widget?api_key=${encodeURIComponent(this.apiKey)}`);t.ok&&(this.config=await t.json())}catch(t){console.error("[AI CS Widget] Failed to fetch config:",t)}this.config||(this.config={site_id:"",name:"Support",color:"#7c3aed",position:"bottom-right",welcome_message:"Hi! How can I help you today?",auto_detect_language:!0})}getLocale(){return this.config?.auto_detect_language&&navigator.language||"en"}render(){let t=typeof this.config?.color=="string"&&/^#[0-9a-f]{6}$/i.test(this.config.color)?this.config.color:"#7c3aed",s=(this.config?.position||"bottom-right")==="bottom-left"?"left: 20px;":"right: 20px;";this.shadow.innerHTML=`
      <style>
        :host {
          --primary: ${t};
          --bg: #09090b;
          --card: #18181b;
          --border: #27272a;
          --text: #fafafa;
          --muted: #a1a1aa;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          font-size: 14px;
        }

        .trigger {
          position: fixed;
          bottom: 20px;
          ${s}
          width: 56px;
          height: 56px;
          border-radius: 50%;
          background: var(--primary);
          color: white;
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 12px rgba(0,0,0,0.3);
          z-index: 99999;
          transition: transform 0.2s;
        }
        .trigger:hover { transform: scale(1.1); }
        .trigger svg { width: 24px; height: 24px; }

        .chat-window {
          position: fixed;
          bottom: 88px;
          ${s}
          width: 380px;
          height: 520px;
          background: var(--bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          display: none;
          flex-direction: column;
          overflow: hidden;
          z-index: 99999;
          box-shadow: 0 8px 32px rgba(0,0,0,0.4);
        }
        .chat-window.open { display: flex; }

        .chat-header {
          padding: 16px;
          background: var(--card);
          border-bottom: 1px solid var(--border);
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .chat-header h3 {
          margin: 0;
          font-size: 15px;
          font-weight: 600;
          color: var(--text);
        }
        .chat-header .close {
          background: none;
          border: none;
          color: var(--muted);
          cursor: pointer;
          padding: 4px;
        }

        .chat-messages {
          flex: 1;
          overflow-y: auto;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .msg {
          max-width: 80%;
          padding: 10px 14px;
          border-radius: 16px;
          font-size: 13px;
          line-height: 1.5;
          word-wrap: break-word;
        }
        .msg strong { font-weight: 600; }
        .msg p { margin: 0 0 6px 0; }
        .msg p:last-child { margin-bottom: 0; }
        .msg ul, .msg ol { margin: 4px 0; padding-left: 18px; }
        .msg li { margin: 2px 0; }
        .msg code {
          background: rgba(255,255,255,0.1);
          padding: 1px 4px;
          border-radius: 3px;
          font-size: 12px;
        }
        .msg.user {
          align-self: flex-end;
          background: var(--primary);
          color: white;
          border-bottom-right-radius: 4px;
        }
        .msg.assistant {
          align-self: flex-start;
          background: var(--card);
          color: var(--text);
          border: 1px solid var(--border);
          border-bottom-left-radius: 4px;
        }
        .msg.admin {
          align-self: flex-start;
          background: rgba(34, 197, 94, 0.15);
          color: var(--text);
          border: 1px solid rgba(34, 197, 94, 0.3);
          border-bottom-left-radius: 4px;
        }
        .msg.admin::before {
          content: 'Support Team';
          display: block;
          font-size: 11px;
          color: #22c55e;
          font-weight: 600;
          margin-bottom: 4px;
        }
        .msg-time {
          font-size: 10px;
          color: var(--muted);
          margin-top: 4px;
          opacity: 0.7;
        }

        .typing {
          align-self: flex-start;
          padding: 10px 14px;
          background: var(--card);
          border: 1px solid var(--border);
          border-radius: 16px;
          border-bottom-left-radius: 4px;
          display: none;
        }
        .typing.show { display: block; }
        .typing span {
          display: inline-block;
          width: 6px;
          height: 6px;
          background: var(--muted);
          border-radius: 50%;
          margin: 0 2px;
          animation: bounce 1.4s infinite ease-in-out;
        }
        .typing span:nth-child(2) { animation-delay: 0.2s; }
        .typing span:nth-child(3) { animation-delay: 0.4s; }
        @keyframes bounce {
          0%, 80%, 100% { transform: scale(0); }
          40% { transform: scale(1); }
        }

        .chat-input {
          padding: 12px 16px;
          border-top: 1px solid var(--border);
          display: flex;
          gap: 8px;
          background: var(--card);
        }
        .chat-input input {
          flex: 1;
          background: var(--bg);
          border: 1px solid var(--border);
          border-radius: 8px;
          padding: 8px 12px;
          color: var(--text);
          font-size: 13px;
          outline: none;
        }
        .chat-input input::placeholder { color: var(--muted); }
        .chat-input input:focus { border-color: var(--primary); }
        .chat-input button {
          background: var(--primary);
          color: white;
          border: none;
          border-radius: 8px;
          padding: 8px 16px;
          cursor: pointer;
          font-size: 13px;
          font-weight: 500;
          white-space: nowrap;
        }
        .chat-input button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .welcome {
          text-align: center;
          padding: 24px;
          color: var(--muted);
          font-size: 13px;
        }

        .satisfaction {
          display: flex;
          gap: 4px;
          justify-content: center;
          padding: 8px;
        }
        .satisfaction button {
          background: none;
          border: 1px solid var(--border);
          border-radius: 6px;
          padding: 4px 8px;
          color: var(--muted);
          cursor: pointer;
          font-size: 12px;
        }
        .satisfaction button:hover {
          border-color: var(--primary);
          color: var(--primary);
        }

        .quick-links {
          padding: 8px 16px;
          display: flex;
          gap: 6px;
          overflow-x: auto;
          background: var(--card);
          border-top: 1px solid var(--border);
        }
        .quick-links:empty { display: none; }
        .quick-links::-webkit-scrollbar { display: none; }
        .quick-link {
          flex-shrink: 0;
          padding: 6px 12px;
          border: 1px solid var(--border);
          border-radius: 16px;
          background: var(--bg);
          color: var(--text);
          font-size: 11px;
          cursor: pointer;
          text-decoration: none;
          white-space: nowrap;
          transition: border-color 0.2s, background 0.2s, color 0.2s;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .quick-link:hover {
          border-color: var(--primary);
          background: var(--primary);
          color: white;
        }

        @media (max-width: 480px) {
          .chat-window {
            width: calc(100vw - 16px);
            height: calc(100vh - 100px);
            bottom: 80px;
            left: 8px;
            right: 8px;
          }
        }
      </style>

      <button type="button" class="trigger" id="trigger" aria-label="Open customer support" aria-controls="chatWindow" aria-expanded="false">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
      </button>

      <div class="chat-window" id="chatWindow" role="region" aria-label="Customer support conversation">
        <div class="chat-header">
          <h3>${c(this.config?.name||"Support")}</h3>
          <button type="button" class="close" id="closeBtn" aria-label="Close customer support">\u2715</button>
        </div>
        <div class="chat-messages" id="chatMessages">
          <div class="welcome">${c(this.config?.welcome_message||"Hi! How can I help?")}</div>
        </div>
        <div class="typing" id="typing">
          <span></span><span></span><span></span>
        </div>
        <div class="quick-links" id="quickLinks">
          ${(Array.isArray(this.config?.quick_links)?this.config.quick_links:[]).slice(0,8).map(n=>{let i=x(n?.url);return i?`<a class="quick-link" href="${c(i)}" target="_blank" rel="noopener noreferrer">${c(n.label)} &rarr;</a>`:""}).join("")}
        </div>
        <div class="chat-input">
          <input type="text" id="msgInput" maxlength="2000" aria-label="Message customer support" placeholder="Type a message..." />
          <button type="button" id="sendBtn">Send</button>
        </div>
      </div>
    `,this.bindEvents()}bindEvents(){let t=this.shadow.getElementById("trigger"),e=this.shadow.getElementById("closeBtn"),s=this.shadow.getElementById("sendBtn"),n=this.shadow.getElementById("msgInput"),i=this.shadow.getElementById("chatWindow"),r=a=>{this.isOpen=a,i.classList.toggle("open",a),t.setAttribute("aria-expanded",String(a)),t.setAttribute("aria-label",a?"Close customer support":"Open customer support"),a?(n.focus(),this.readHumanReplies()):(this.stopReplyPoll(),t.focus())};t.addEventListener("click",()=>r(!this.isOpen)),e.addEventListener("click",()=>r(!1)),i.addEventListener("keydown",a=>{a.key==="Escape"&&(a.preventDefault(),r(!1))}),s.addEventListener("click",()=>this.sendMessage()),n.addEventListener("keydown",a=>{a.key==="Enter"&&!a.shiftKey&&(a.preventDefault(),this.sendMessage())})}async sendMessage(){let t=this.shadow.getElementById("msgInput"),e=t.value.trim();if(!e||this.isLoading)return;t.value="",this.addMessage("user",e),this.isLoading=!0,this.showTyping(!0);let s=new AbortController;this.answerRequest=s;let n=setTimeout(()=>s.abort(),45e3),i=f(503);try{let r=await fetch(`${this.apiBase}/api/chat`,{method:"POST",credentials:"omit",signal:s.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({api_key:this.apiKey,conversation_id:this.conversationId,visitor_id:this.visitorId,message:e,locale:this.getLocale()})}),a=r.headers.get("X-Conversation-Id");if(a&&(this.conversationId=a),!r.ok)throw i=f(r.status),new Error("Assistant request failed");let u=r.body?.getReader(),b=new h,d="";if(!u)throw new Error("Assistant returned no readable response");try{this.showTyping(!1);let p=this.addMessage("assistant","");for(;;){let{done:m,value:g}=await u.read();if(m)break;d+=b.push(g),p.textContent=d,this.scrollToBottom()}if(d+=b.finish(),!d.trim())throw new Error("The assistant returned no answer");if(p){let m=d.replace(/\[NEEDS_HUMAN:(HIGH|NORMAL)\]/g,"").trim(),g=p.querySelector(".msg-time");p.innerHTML=this.renderMarkdown(m),g&&p.appendChild(g)}}finally{u.releaseLock()}}catch{s.abort(),this.isConnected&&this.addMessage("assistant",i)}finally{clearTimeout(n),this.answerRequest===s&&(this.answerRequest=null),this.isLoading=!1,this.showTyping(!1),this.scheduleReplyPoll()}}addMessage(t,e){let s=this.shadow.getElementById("chatMessages"),n=s.querySelector(".welcome");n&&n.remove();let i=document.createElement("div");i.className=`msg ${t}`,i.textContent=e;let r=document.createElement("div");return r.className="msg-time",r.textContent=new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),i.appendChild(r),s.appendChild(i),this.scrollToBottom(),this.messages.push({role:t,content:e,time:new Date().toISOString()}),i}showTyping(t){let e=this.shadow.getElementById("typing");e&&e.classList.toggle("show",t)}scrollToBottom(){let t=this.shadow.getElementById("chatMessages");t&&(t.scrollTop=t.scrollHeight)}renderMarkdown(t){let e=t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");return e=e.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>"),e=e.replace(/`([^`]+)`/g,"<code>$1</code>"),e=e.replace(/^[-•] (.+)$/gm,"<li>$1</li>"),e=e.replace(/((?:<li>.*<\/li>\n?)+)/g,"<ul>$1</ul>"),e=e.replace(/\n\n/g,"</p><p>"),e=`<p>${e}</p>`,e=e.replace(/\n/g,"<br>"),e=e.replace(/<p>\s*<\/p>/g,""),e}};customElements.get("ai-chat-widget")||customElements.define("ai-chat-widget",y);(function(){let o=document.currentScript,l=o?.getAttribute("data-api-key");if(!l)return;let t=o?.src?new URL(o.src,window.location.href).origin:window.location.origin,e=()=>{if(document.querySelector("ai-chat-widget"))return;let s=document.createElement("ai-chat-widget");s.setAttribute("data-api-key",l),s.setAttribute("data-api-base",t),document.body.appendChild(s)};document.body?e():document.addEventListener("DOMContentLoaded",e,{once:!0})})();})();
