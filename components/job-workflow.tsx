'use client';
import {jobWorkflow,workflowStages} from '@/lib/job-workflow';
import type {Job} from '@/lib/types';
import {useApp} from './store';
import {Button,Card} from './ui';

export function JobWorkflowGuide({job,onTab}:{job:Job;onTab:(tab:'overview'|'inspection'|'repair'|'estimate'|'payments')=>void}){
  const {actor}=useApp(),guide=jobWorkflow(job,actor);
  const label={overview:'Kabul bilgilerini göster',inspection:'Kontrol listesine git',repair:'Onarım ve son kontrolü aç',estimate:'Teklif ve onay durumunu göster',payments:'Tahsilatı göster'}[guide.tab];
  return <Card title={guide.title} sub={`Bu adımın sorumlusu: ${guide.owner}`}>
    <div className="stack"><p>{guide.explanation}</p><p><strong>Sizin yapacağınız:</strong> {guide.yourStep}</p>
      <div><Button size="sm" icon="arrow" onClick={()=>onTab(guide.tab)}>{label}</Button></div>
      <details><summary className="small strong">Tüm aşamalar ve sorumluları</summary><div className="table-wrap mt"><table className="table small"><thead><tr><th>Aşama</th><th>Kim ilerletir?</th><th>Ne yapılır?</th></tr></thead><tbody>{workflowStages.map(stage=><tr key={stage.status}><td className={stage.status===job.status?'strong':''}>{stage.label}</td><td>{stage.owner}</td><td>{stage.instruction}</td></tr>)}</tbody></table></div></details>
    </div>
  </Card>;
}
