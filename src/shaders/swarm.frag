precision highp float;varying vec2 q;varying vec4 vC;void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vC*(exp(-r*4.)-.018);}
