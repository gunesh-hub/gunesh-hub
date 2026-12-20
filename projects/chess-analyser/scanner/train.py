"""Train the local 24x24 classifier. Run get.py first. Requires torch, numpy, opencv-python-headless, cairosvg."""
import random, time
from random import choice,uniform as u, random as r
import cv2, cairosvg, torch, numpy as np
from torch import nn
torch.set_num_threads(4)
random.seed(31);torch.manual_seed(31);np.random.seed(31)
styles='cburnett merida chessnut staunty leipzig chess7 mpchess maestro fresca california tatiana cardinal dubrovny kiwen-suwi'.split()
names=[c+p for c in 'wb' for p in 'KQRBNP']
def read(style,name):
    im=cv2.imdecode(np.frombuffer(cairosvg.svg2png(url=f'pieces/{style}/{name}.svg',output_width=72,output_height=72),np.uint8),-1)
    alpha=im[:,:,3].astype(np.float32)/255
    return np.stack([cv2.cvtColor(im,cv2.COLOR_BGRA2GRAY).astype(np.float32)*alpha,alpha],axis=2)
pieces=[[read(style,name) for style in styles] for name in names]
def draw(i):
    bg=u(46,246)
    im=np.full((48,48),bg,np.float32)
    if r()<0.3:
        tmp=im.astype('uint8');cv2.putText(tmp,choice('12345678abcd'),choice([(0,7),(40,47)]),0,0.27,255-bg,1); im[:]=tmp
    if r()<.28:
        w=choice([0,47])
        im[w]=u(20,250);im[:,w]=u(20,250)
    if i:
        pix=choice(pieces[i-1])
        m=cv2.getRotationMatrix2D((35.5,35.5),u(-5,5),u(.84,1.07)*2/3)
        m[0,1]+=u(-.034,.034)
        m[0,0]*=u(.95,1.05)
        m[:,2]+=[u(-14.1,-9.9),u(-14.1,-9.9)]
        tmp=cv2.warpAffine(pix,m,(48,48))
        a=tmp[:,:,1]
        if r()<.6:im*=1-u(.1,.42)*np.roll(a,2,0)
        im=im*(1-a)+tmp[:,:,0]*u(.78,1.)+a*u(0,33)
    elif r()<.22:
        cv2.circle(im,(24,24),int(u(4,11)),bg+u(-65,65),-1)
    if r()<.085:
        cv2.line(im,(0,int(u(1,47))),(47,int(u(1,47))),u(40,235),int(u(1,6)))
    im=cv2.resize(im,(24,24),interpolation=cv2.INTER_AREA)
    if r()<.66: im=cv2.GaussianBlur(im,(5,5),u(.3,1.06))
    im=(im-128)*u(.62,1.15)+u(99,154)+np.random.randn(24,24)*u(0,9)
    if r()<.18: im[::2]+=u(-20,20)
    return np.clip(im,0,255).astype('uint8')
def dataset(n):
    y=np.random.randint(0,13,n)
    x=torch.tensor(np.stack([draw(i) for i in y])).float().unsqueeze(1)/127.5-1
    return x,torch.tensor(y)
def train():
    start=time.time()
    m=nn.Sequential(nn.Conv2d(1,12,3,padding=1),nn.ReLU(),nn.MaxPool2d(2),
        nn.Conv2d(12,20,3,padding=1),nn.ReLU(),nn.MaxPool2d(2),
        nn.Conv2d(20,32,3,padding=1),nn.ReLU(),nn.MaxPool2d(2),
        nn.Flatten(),nn.Linear(288,64),nn.ReLU(),nn.Linear(64,13)).to(memory_format=torch.channels_last)
    opt=torch.optim.AdamW(m.parameters(),lr=.003)
    a,b=dataset(2600)
    for j in range(16):
        if j%4==0:x,y=dataset(36000)
        if j in (9,13,15):opt.param_groups[0]['lr']*=.4
        m.train()
        for s in torch.randperm(len(x)).split(192):
            opt.zero_grad(set_to_none=True)
            loss=nn.functional.cross_entropy(m(x[s].contiguous(memory_format=torch.channels_last)),y[s])
            loss.backward()
            opt.step()
        m.eval()
        with torch.no_grad():
            out=torch.cat([m(v) for v in a.split(192)])
            print(j,round(time.time()-start,2),(out.argmax(1)==b).float().mean().item(),flush=True)
            np.concatenate([p.detach().numpy().ravel() for p in m.parameters()]).astype('<f4').tofile('model.bin')
if __name__=='__main__':train()
