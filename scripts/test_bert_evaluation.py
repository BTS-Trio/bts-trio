import unittest
from unittest.mock import patch
from scripts.evaluate_bert import evaluate,validate


class EvaluationTests(unittest.TestCase):
    def data(self):
        return {'label_definitions':{'A':'first','B':'second'},'human_review':'approved',
            'held_out_confirmed':True,'records':[{'id':'1','text':'first example','expected_label':'A'},
            {'id':'2','text':'second example','expected_label':'B'}]}
    def test_unreviewed_dataset_cannot_produce_accuracy(self):
        data=self.data();data['human_review']='pending'
        result=evaluate(data)
        self.assertIsNone(result['accuracy']);self.assertFalse(result['model_inference_performed'])
    def test_missing_model_never_reports_zero_accuracy(self):
        with patch('scripts.evaluate_bert.status',return_value={'runtime_ready':False}):result=evaluate(self.data())
        self.assertEqual(result['status'],'blocked');self.assertIsNone(result['accuracy'])
    def test_training_overlap_and_duplicate_text_are_rejected(self):
        data=self.data();data['training_record_ids']=['1']
        with self.assertRaises(ValueError):validate(data)
        data=self.data();data['records'][1]['text']='first  example'
        with self.assertRaises(ValueError):validate(data)
    def test_known_predictions_have_independently_expected_metrics(self):
        def predict(text):return {'status':'model_output_not_fact_verdict','prediction':[{'label':'A','score':0.75}]}
        with patch('scripts.evaluate_bert.status',return_value={'runtime_ready':True}):result=evaluate(self.data(),predict=predict)
        self.assertEqual(result['accuracy'],0.5);self.assertAlmostEqual(result['macro_f1'],1/3)
        self.assertEqual(result['confusion_matrix'],{'A':{'A':1,'B':0},'B':{'A':1,'B':0}})
    def test_unknown_label_or_nonfinite_score_is_rejected(self):
        for label,score in [('UNKNOWN',0.9),('A',float('nan'))]:
            def predict(text):return {'status':'model_output_not_fact_verdict','prediction':[{'label':label,'score':score}]}
            with patch('scripts.evaluate_bert.status',return_value={'runtime_ready':True}),self.assertRaises(ValueError):evaluate(self.data(),predict=predict)
    def test_check_only_does_not_invoke_model(self):
        def predict(text):raise AssertionError('must not run')
        with patch('scripts.evaluate_bert.status',return_value={'runtime_ready':True}):result=evaluate(self.data(),check_only=True,predict=predict)
        self.assertEqual(result['status'],'ready_for_evaluation');self.assertIsNone(result['accuracy'])
