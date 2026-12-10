import unittest
from impact_dynamic_commit import delta
from server.impact_read_api import article, evidence_id, decode_id, safe_url

class ImpactEFTests(unittest.TestCase):
    def test_delta(self):
        k=('tour','x'); a=('TOUR','statistic',{'human_review':'pending','value':1}); b=('TOUR','statistic',{'human_review':'pending','value':2})
        self.assertEqual(delta(({k:a},{}),({k:b},{})),({k:b},{}))
        with self.assertRaises(ValueError): delta(({k:a},{}),({},{}))
    def test_review_protected(self):
        k=('tour','x'); a=('TOUR','statistic',{'human_review':'approved'}); b=('TOUR','statistic',{'human_review':'pending'})
        with self.assertRaises(ValueError): delta(({k:a},{}),({k:b},{}))
    def test_history_protected(self):
        with self.assertRaises(ValueError): delta(({}, {'run':1}),({}, {'run':2}))
    def test_id_and_projection(self):
        key=evidence_id('un_news','x'); self.assertEqual(decode_id(key),['un_news','x'])
        item=article('un_news','x','UN',{'title':'Example','url':'https://example.org/article','human_review':'approved','private_note':'private'})
        self.assertEqual(item['human_review'],'pending'); self.assertNotIn('private_note',item)
    def test_unsafe_links(self):
        self.assertEqual(safe_url('https://example.org/?unknown=value'),'')
        self.assertEqual(safe_url('http://example.org/'),'')
        self.assertIsNone(article('un_news','x','UN',{'title':'x','url':'javascript:alert(1)'}))
if __name__=='__main__': unittest.main()
