"""Run from the repo root with python -m scripts.verify_gemini. Sends only these fixtures."""
import base64
from pathlib import Path
from urllib.parse import urlencode
from PIL import Image, ImageDraw, ImageFont
from dotenv import load_dotenv
from fastapi import HTTPException
from backend import gemini

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT/'.env')


def fixtures():
    folder = ROOT/'tests'/'vision_samples'
    folder.mkdir(exist_ok=True)
    font = ImageFont.truetype('arial.ttf',72)
    for shape,color,caption in [('circle','red','APPLE 427'),('square','blue','TRAIN 519'),('triangle','green','PARK 382')]:
        im=Image.new('RGB',(800,540),'white')
        draw=ImageDraw.Draw(im)
        if shape=='circle':
            draw.ellipse((250,40,550,340),fill=color)
        elif shape=='square':
            draw.rectangle((250,40,550,340),fill=color)
        else:
            draw.polygon([(400,40),(235,340),(565,340)],fill=color)
        draw.text((400,435),caption,anchor='mm',fill='black',font=font)
        path=folder/(shape+'.jpg')
        im.save(path,quality=95)
        yield base64.b64encode(path.read_bytes()).decode(),shape,color,caption


def main():
    images=list(fixtures())
    print('Local images:',len(images))
    url='?pageSize=100'
    models=[]
    while url:
        page=gemini.request(url)
        models.extend(m['name'].removeprefix('models/') for m in page['models']
                      if 'generateContent' in m.get('supportedGenerationMethods',[]))
        token=page.get('nextPageToken')
        url='?'+urlencode({'pageToken':token}) if token else ''
    print('Available generation models:',', '.join(models))
    candidates=[m for m in models if m.startswith('gemini-') and ('flash' in m or 'pro' in m)
                and not any(s in m for s in ('image','tts','audio','robotics','live','computer-use'))]
    candidates.sort(key=lambda m:(m!='gemini-2.5-flash','preview' in m,'flash' not in m))
    for model in candidates[:5]:
        try:
            for image,shape,color,caption in images:
                description=gemini.vision(image,'describe','en-IN',model=model)
                print(model,shape,'description:',description)
                if not all(term in description.lower() for term in (shape,color)):
                    break
                ocr=gemini.vision(image,'ocr','en-IN',model=model)
                print(model,shape,'OCR:',ocr)
                if ' '.join(ocr.split())!=caption:
                    break
            else:
                print('Verified UNVOX_VISION_MODEL='+model)
                return
        except HTTPException as err:
            print(model,err.detail)
            if err.status_code==429 or '401' in err.detail or '403' in err.detail:
                raise
    raise SystemExit('No model passed all image checks.')


if __name__=='__main__':
    try:
        main()
    except HTTPException as err:
        raise SystemExit(err.detail)
