// Independent angular interval intersection on each possible anchor circle.
// Each other annulus permits two closed arcs. Split wrapped arcs at zero.
extern "C" __global__ void angular_check(const double* input,const int* n,int* result) {
 const int id=blockIdx.x*blockDim.x+threadIdx.x;
 if(id>=*n)return;
 const int index=id/581;
 const double *pts=input+17*index;
 const double r=0.5*(20+id%581), eps=pts[16];
 const double low=r-eps,high=r+eps,pi=3.141592653589793,tau=pi*2;
 result[id]=0;
 for(int i=0;i<8;i++)for(int a=0;a<2;a++){
   const double len=a?high:low;
   double2 arcs[20],next[20];
   int count=1;
   arcs[0]=make_double2(0,tau);
   for(int j=0;j<8&&count;j++){
     if(i==j)continue;
     const double dx=pts[j*2]-pts[i*2],dy=pts[j*2+1]-pts[i*2+1];
     const double d2=dx*dx+dy*dy,denom=2*sqrt(d2)*len;
     const double minCos=(len*len+d2-high*high)/denom;
     const double maxCos=(len*len+d2-low*low)/denom;
     if(minCos>1||maxCos< -1){count=0;break;}
     if(minCos<=-1&&maxCos>=1)continue;
     const double small=acos(fmin(1.,maxCos)),large=acos(fmax(-1.,minCos));
     const double phi=atan2(dy,dx);
     int nc=0;
     for(int sign=-1;sign<=1;sign+=2){
       double left=phi+(sign==1?small:-large),right=phi+(sign==1?large:-small);
       while(left<0){left+=tau;right+=tau;}
       for(int wrap=0;wrap<2;wrap++){
         for(int p=0;p<count;p++){
           const double lo=fmax(arcs[p].x,left),hi=fmin(arcs[p].y,right);
           if(lo<=hi+1e-12){
             if(nc>=20){result[id]=-1;return;}
             next[nc++]=make_double2(lo,hi);
           }
         }
         if(right<tau)break;
         left-=tau;right-=tau;
       }
     }
     for(int p=0;p<nc;p++)arcs[p]=next[p];
     count=nc;
   }
   if(count){result[id]=1;return;}
 }
}
