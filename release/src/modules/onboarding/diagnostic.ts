import type {PublicAudit} from './client-contracts';
export interface DiagnosticFinding {kind:'strength'|'issue'|'unknown';title:string;evidence:string;action:string}
export function publicFindings(page:PublicAudit):DiagnosticFinding[]{return [
 {kind:'strength',title:'公开首页可读取',evidence:`HTTP ${page.status}，${page.bytes} 字节；${page.checked_at}`,action:'保留可访问的公开正文；这不证明已经收录或获得排名。'},
 page.title?{kind:'strength',title:'发现页面标题',evidence:page.title,action:'核对是否清楚表达品牌的目标客户和任务，不为关键词密度改写。'}:{kind:'issue',title:'公开 HTML 未发现标题',evidence:'未识别到 title 内容。',action:'检查页面输出，并为公开营销页提供明确、独特的标题。'},
 page.description?{kind:'strength',title:'发现页面描述',evidence:page.description,action:'让描述与实际服务和下一步一致；不能保证搜索引擎按此展示。'}:{kind:'issue',title:'公开 HTML 未发现描述',evidence:'未识别到 meta description。',action:'说明用户问题、服务价值与下一步，避免夸大尚未交付的能力。'},
 {kind:page.h1_count===1?'strength':'issue',title:page.h1_count===1?'发现一个主标题':'需要复核主标题',evidence:`公开 HTML 中识别到 ${page.h1_count} 个 H1。`,action:page.h1_count===1?'保留清晰的页面主题。':'先在浏览器复核渲染结果，再调整主标题；不能仅因源码未识别就重做页面。'},
 page.canonical?{kind:'strength',title:'发现规范地址声明',evidence:page.canonical,action:'检查是否指向真实公开主地址；声明本身不保证搜索引擎采用。'}:{kind:'issue',title:'未发现规范地址声明',evidence:'本次源码检查未识别到 canonical。',action:'为公开营销页补充正确的自引用 canonical，并统一域名与重定向。'},
 {kind:'unknown',title:'访问量与搜索表现尚未测量',evidence:'未访问品牌的 GA4、GSC 或私人访问日志。',action:'取得授权后使用实际数据建立基线，不把估算或未知值显示成真实访客数。'},
 {kind:'unknown',title:'咨询承接需要实际测试',evidence:'公开 HTML 不能证明客服回答正确、线索保存或人工联系送达。',action:'选择真实问题，分别测试挂件呈现、回答、记录和人工联系；用问题缺口指导服务范围。'},
 ];}
