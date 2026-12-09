"""Evaluate a user-reviewed local classifier dataset without downloading models."""
import argparse
import hashlib
import json
import math
from pathlib import Path

from server.bert_adapter import classify, status


def validate(data):
    definitions=data.get('label_definitions')
    rows=data.get('records')
    if not isinstance(definitions,dict) or len(definitions)<2 or not all(
        isinstance(k,str) and k.strip() and isinstance(v,str) and v.strip() for k,v in definitions.items()):
        raise ValueError('label_definitions_required')
    if not isinstance(rows,list) or not rows:raise ValueError('evaluation_records_required')
    ids=set(); texts=set();train=set(data.get('training_record_ids',[]))
    for row in rows:
        identifier=row.get('id');text=row.get('text');label=row.get('expected_label')
        if not isinstance(identifier,str) or not identifier.strip() or identifier in ids:
            raise ValueError('record_id_missing_or_duplicated')
        if identifier in train:raise ValueError('training_test_overlap')
        if not isinstance(text,str) or not text.strip() or len(text)>20000:
            raise ValueError('invalid_evaluation_text')
        fingerprint=hashlib.sha256(' '.join(text.split()).encode()).hexdigest()
        if fingerprint in texts:raise ValueError('duplicated_evaluation_text')
        if label not in definitions:raise ValueError('undefined_expected_label')
        ids.add(identifier);texts.add(fingerprint)
    return rows


def evaluate(data,check_only=False,predict=classify):
    rows=validate(data)
    readiness=status()
    report={'status':'blocked','model':readiness,'record_count':len(rows),
        'scope':'local classification evaluation, not external fact verification',
        'accuracy':None,'macro_f1':None,'model_inference_performed':False}
    if data.get('human_review')!='approved' or not data.get('held_out_confirmed'):
        return {**report,'reason':'human_review_and_held_out_confirmation_required'}
    if not readiness['runtime_ready']:return {**report,'reason':'model_not_ready'}
    if check_only:return {**report,'status':'ready_for_evaluation','reason':'check_only_no_inference'}
    labels=list(data['label_definitions']);matrix={a:{b:0 for b in labels} for a in labels}
    predictions=[]
    for row in rows:
        result=predict(row['text'])
        if result.get('status')!='model_output_not_fact_verdict':
            return {**report,'model_inference_performed':True,'reason':'model_inference_unavailable'}
        predictions_raw=result.get('prediction')
        if not isinstance(predictions_raw,list) or len(predictions_raw)!=1:
            raise ValueError('single_label_prediction_required')
        prediction=predictions_raw[0];label=prediction.get('label');score=prediction.get('score')
        if label not in labels or isinstance(score,bool) or not isinstance(score,(float,int)) or not math.isfinite(score) or not 0<=score<=1:
            raise ValueError('invalid_model_label_or_score')
        matrix[row['expected_label']][label]+=1
        predictions.append({'id':row['id'],'expected_label':row['expected_label'],'predicted_label':label,'score':score})
    f1=[]
    for label in labels:
        tp=matrix[label][label];fp=sum(matrix[a][label] for a in labels if a!=label)
        fn=sum(matrix[label][b] for b in labels if b!=label)
        f1.append(2*tp/(2*tp+fp+fn) if 2*tp+fp+fn else 0)
    return {**report,'status':'evaluated','reason':None,'model_inference_performed':True,
        'accuracy':sum(matrix[x][x] for x in labels)/len(rows),'macro_f1':sum(f1)/len(f1),
        'confusion_matrix':matrix,'predictions':predictions,
        'note':'Classification agreement on the supplied dataset only; not proof that an article is true.'}


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dataset',type=Path);parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--check-only',action='store_true');args=parser.parse_args()
    data=json.loads(args.dataset.read_text(encoding='utf-8-sig'))
    result=evaluate(data,args.check_only)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(result,ensure_ascii=True))
    raise SystemExit(2 if result['status']=='blocked' else 0)
