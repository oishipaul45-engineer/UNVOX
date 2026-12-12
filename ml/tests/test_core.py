import unittest
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'gesture'))
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'incidents'))
from features import normalize_hand
from analyze import analyze

class CoreTests(unittest.TestCase):
    def test_landmark_shape_and_translation_invariance(self):
        hand=[[.1+i*.01,.2+i*.025,.03*i] for i in range(21)]
        shifted=[[x+.5,y-.15,z+.02] for x,y,z in hand]
        a=normalize_hand(hand)
        b=normalize_hand(shifted)
        self.assertEqual(len(a),63)
        for x,y in zip(a,b): self.assertAlmostEqual(x,y,places=4)
    def test_incident_location_guard(self):
        rows=[{'id':str(i),'category':'Ramp','description':'Wheelchair ramp missing at entry','location':loc} for i,loc in enumerate(['A','B','A'])]
        result=analyze(rows,threshold=.2)
        self.assertEqual(len(result['links']),1)
        self.assertEqual({result['links'][0]['source'],result['links'][0]['target']},{'0','2'})

if __name__=='__main__': unittest.main()
