"use client";
import {useState} from "react";
import {useSite} from "@/components/site-context";
import {ReportPanel} from "./report-panel";
import AdvancedAnalysis from "./advanced-analysis";
export default function ReportsPage(){const {siteId,locale}=useSite();const [expanded,setExpanded]=useState(false);return <div><ReportPanel siteId={siteId} locale={locale}/><details className="mt-8 border-t border-border pt-5" onToggle={event=>setExpanded(event.currentTarget.open)}><summary className="cursor-pointer text-sm font-medium">深入分析咨询主题与改进建议</summary>{expanded&&<div className="mt-6"><AdvancedAnalysis key={siteId}/></div>}</details></div>;}
