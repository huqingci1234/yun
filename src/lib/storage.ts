import { AwsClient } from '../vendor/aws4fetch.js';
import type { Env } from '../utils/types';

export interface StoredObject {
  key: string; size: number; etag: string; httpEtag: string; uploaded: Date;
  httpMetadata: Record<string, string>; customMetadata: Record<string, string>;
}
export interface StoredPage {
  objects: StoredObject[]; delimitedPrefixes: string[]; truncated: boolean; cursor?: string;
}
export interface MultipartPart { partNumber: number; etag: string }
export interface MultipartUpload {
  uploadId: string;
  uploadPart(partNumber: number, body: ReadableStream | ArrayBuffer | ArrayBufferView | Blob | string): Promise<MultipartPart>;
  complete(parts: MultipartPart[]): Promise<StoredObject>;
  abort(): Promise<void>;
}
export interface StorageBucket {
  list(options?: {prefix?:string;delimiter?:string;cursor?:string;limit?:number;include?:string[]}): Promise<StoredPage>;
  head(key:string): Promise<StoredObject|null>;
  get(key:string, options?: {range?:{offset:number;length:number}}): Promise<(StoredObject & {body:ReadableStream|null})|null>;
  put(key:string, body:BodyInit|null, options?:{httpMetadata?:Record<string,string>;customMetadata?:Record<string,string>}): Promise<StoredObject|null>;
  delete(key:string|string[]): Promise<void>;
  createMultipartUpload(key:string, options?:{httpMetadata?:Record<string,string>;customMetadata?:Record<string,string>}): Promise<MultipartUpload>;
  resumeMultipartUpload(key:string, uploadId:string): MultipartUpload;
}

function xmlEscape(value:string):string { return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;'); }
function xmlDecode(value:string):string { return value.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&'); }
function tag(xml:string,name:string):string { const m=new RegExp('<'+name+'>([\\s\\S]*?)</'+name+'>').exec(xml); return m ? xmlDecode(m[1]) : ''; }
function dateOrNow(value:string):Date { const d=new Date(value); return Number.isNaN(d.getTime()) ? new Date() : d; }

const bucketCache = new WeakMap<object, StorageBucket>();

export class NeonS3Bucket implements StorageBucket {
  private client: AwsClient;
  private endpoint: string;
  private bucket: string;
  constructor(env: Env) {
    const endpoint=env.NEON_S3_ENDPOINT;
    const bucket=env.NEON_S3_BUCKET || 'cloudvault-files';
    if (!endpoint || !env.NEON_S3_ACCESS_KEY_ID || !env.NEON_S3_SECRET_ACCESS_KEY) {
      throw new Error('Neon Object Storage is not configured. Set NEON_S3_ENDPOINT, NEON_S3_BUCKET, NEON_S3_ACCESS_KEY_ID and NEON_S3_SECRET_ACCESS_KEY.');
    }
    this.endpoint=endpoint.replace(/\/$/,'');
    this.bucket=bucket;
    this.client=new AwsClient({accessKeyId:env.NEON_S3_ACCESS_KEY_ID,secretAccessKey:env.NEON_S3_SECRET_ACCESS_KEY,service:'s3',region:env.NEON_S3_REGION || 'us-east-1',retries:0});
  }
  private objectUrl(key:string, query?:Record<string,string>):string {
    const path=key.split('/').map(encodeURIComponent).join('/');
    const url=new URL(this.endpoint+'/'+encodeURIComponent(this.bucket)+(key ? '/'+path : ''));
    if(query) for(const [k,v] of Object.entries(query)) url.searchParams.set(k,v);
    return url.toString();
  }
  private async request(url:string, init:RequestInit={}):Promise<Response> {
    const headers=new Headers(init.headers);
    if(init.body && !headers.has('Content-Type')) headers.set('Content-Type','application/octet-stream');
    const response=await this.client.fetch(url,{...init,headers});
    if(!response.ok) {
      const detail=(await response.text()).slice(0,1200);
      throw new Error('Neon Storage '+response.status+': '+detail);
    }
    return response;
  }
  private fromHeaders(key:string, headers:Headers):StoredObject {
    const etag=headers.get('ETag') || '';
    const httpMetadata:Record<string,string>={};
    const contentType=headers.get('Content-Type'); if(contentType) httpMetadata.contentType=contentType;
    const customMetadata:Record<string,string>={};
    const uploadedAt=headers.get('x-amz-meta-uploadedat'); if(uploadedAt) customMetadata.uploadedAt=uploadedAt;
    return {key,size:Number(headers.get('Content-Length') || 0),etag,httpEtag:etag,uploaded:dateOrNow(headers.get('Last-Modified') || ''),httpMetadata,customMetadata};
  }
  async head(key:string):Promise<StoredObject|null> {
    const response=await this.client.fetch(this.objectUrl(key),{method:'HEAD'});
    if(response.status===404) return null;
    if(!response.ok) throw new Error('Neon Storage HEAD '+response.status+': '+(await response.text()).slice(0,500));
    return this.fromHeaders(key,response.headers);
  }
  async get(key:string, options?:{range?:{offset:number;length:number}}):Promise<(StoredObject&{body:ReadableStream|null})|null> {
    const headers=new Headers();
    if(options?.range) headers.set('Range',`bytes=${options.range.offset}-${options.range.offset+options.range.length-1}`);
    const response=await this.client.fetch(this.objectUrl(key),{headers});
    if(response.status===404) return null;
    if(!response.ok) throw new Error('Neon Storage GET '+response.status+': '+(await response.text()).slice(0,500));
    const object=this.fromHeaders(key,response.headers);
    if(options?.range) object.size=options.range.length;
    return {...object,body:response.body};
  }
  async put(key:string, body:BodyInit|null, options:{httpMetadata?:Record<string,string>;customMetadata?:Record<string,string>}={}):Promise<StoredObject|null> {
    const headers=new Headers();
    if(options.httpMetadata?.contentType) headers.set('Content-Type',options.httpMetadata.contentType);
    if(options.customMetadata?.uploadedAt) headers.set('x-amz-meta-uploadedat',options.customMetadata.uploadedAt);
    const response=await this.request(this.objectUrl(key),{method:'PUT',headers,body:body as BodyInit});
    const head=await this.head(key);
    if(!head) throw new Error('Uploaded object is not visible in Neon Storage');
    return head;
  }
  async delete(key:string|string[]):Promise<void> {
    const keys=Array.isArray(key)?key:[key];
    if(keys.length===1) { await this.request(this.objectUrl(keys[0]),{method:'DELETE'}); return; }
    for(let i=0;i<keys.length;i+=1000) {
      const xml='<Delete>'+keys.slice(i,i+1000).map(k=>'<Object><Key>'+xmlEscape(k)+'</Key></Object>').join('')+'<Quiet>true</Quiet></Delete>';
      const response=await this.request(this.objectUrl('',{delete:''}),{method:'POST',headers:{'Content-Type':'application/xml'},body:xml});
      const result=await response.text();
      if(result.includes('<Error>')) throw new Error('Neon Storage could not delete one or more objects: '+result.slice(0,500));
    }
  }
  async list(options:{prefix?:string;delimiter?:string;cursor?:string;limit?:number}={}):Promise<StoredPage> {
    const query:Record<string,string>={'list-type':'2','max-keys':String(options.limit ?? 1000),'encoding-type':'url'};
    if(options.prefix) query.prefix=options.prefix;
    if(options.delimiter) query.delimiter=options.delimiter;
    if(options.cursor) query['continuation-token']=options.cursor;
    const response=await this.request(this.objectUrl('',query));
    const xml=await response.text();
    const objects:StoredObject[]=[];
    for(const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const row=m[1]; let key=tag(row,'Key');
      try { key=decodeURIComponent(key); } catch {}
      const etag=tag(row,'ETag');
      const metadata:Record<string,string>={};
      const size=Number(tag(row,'Size') || 0);
      objects.push({key,size,etag,httpEtag:etag,uploaded:dateOrNow(tag(row,'LastModified')),httpMetadata:metadata,customMetadata:{}});
    }
    const delimitedPrefixes:string[]=[];
    for(const m of xml.matchAll(/<CommonPrefixes>([\s\S]*?)<\/CommonPrefixes>/g)) {
      let prefix=tag(m[1],'Prefix'); try {prefix=decodeURIComponent(prefix);}catch{} delimitedPrefixes.push(prefix);
    }
    const truncated=tag(xml,'IsTruncated')==='true';
    const cursor=tag(xml,'NextContinuationToken') || undefined;
    return {objects,delimitedPrefixes,truncated,cursor};
  }
  async createMultipartUpload(key:string, options:{httpMetadata?:Record<string,string>;customMetadata?:Record<string,string>}={}):Promise<MultipartUpload> {
    const headers=new Headers();
    if(options.httpMetadata?.contentType) headers.set('Content-Type',options.httpMetadata.contentType);
    if(options.customMetadata?.uploadedAt) headers.set('x-amz-meta-uploadedat',options.customMetadata.uploadedAt);
    const response=await this.request(this.objectUrl(key,{uploads:''}),{method:'POST',headers});
    const uploadId=tag(await response.text(),'UploadId');
    if(!uploadId) throw new Error('Neon Storage did not return an upload ID');
    return this.resumeMultipartUpload(key,uploadId);
  }
  resumeMultipartUpload(key:string,uploadId:string):MultipartUpload {
    const query={uploadId};
    return {
      uploadId,
      uploadPart:async(partNumber,body)=>{
        const response=await this.request(this.objectUrl(key,{uploadId,partNumber:String(partNumber)}),{method:'PUT',body:body as BodyInit});
        const etag=response.headers.get('ETag');
        if(!etag) throw new Error('Neon Storage did not return a part ETag');
        return {partNumber,etag};
      },
      complete:async(parts)=>{
        const sorted=[...parts].sort((a,b)=>a.partNumber-b.partNumber);
        const xml='<CompleteMultipartUpload>'+sorted.map(p=>'<Part><PartNumber>'+p.partNumber+'</PartNumber><ETag>'+xmlEscape(p.etag)+'</ETag></Part>').join('')+'</CompleteMultipartUpload>';
        const response=await this.request(this.objectUrl(key,query),{method:'POST',headers:{'Content-Type':'application/xml'},body:xml});
        const text=await response.text();
        if(text.includes('<Error>')) throw new Error('Neon Storage multipart completion failed: '+text.slice(0,500));
        const head=await this.head(key);
        if(!head) throw new Error('Completed upload is not visible in Neon Storage');
        return head;
      },
      abort:async()=>{await this.request(this.objectUrl(key,query),{method:'DELETE'});}
    };
  }
}

export function getBucket(env:Env):StorageBucket {
  const testBucket=(env as Env & {STORAGE_TEST_BUCKET?:StorageBucket}).STORAGE_TEST_BUCKET;
  if(testBucket) return testBucket;
  const key=env as object;
  const cached=bucketCache.get(key);
  if(cached) return cached;
  const bucket=new NeonS3Bucket(env);
  bucketCache.set(key,bucket);
  return bucket;
}
