"use client";
import {useSite} from "@/components/site-context";
import {browserKnowledgeApi} from "../versions/browser-client";
import {KnowledgeWorkspace} from "./knowledge-workspace";
export default function KnowledgePage(){const {siteId}=useSite();return <KnowledgeWorkspace key={siteId} siteId={siteId} api={browserKnowledgeApi}/>;}
