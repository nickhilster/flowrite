import type { AppConfig } from '@mlc-ai/web-llm';
export const WEBGPU_MODEL='Qwen2.5-0.5B-Instruct-q4f16_1-MLC';
export const WEBGPU_REVISION='32ff081fe7e4dfe4ffb167b94c66fdf11e02b8ad';
export const WEBGPU_WASM_SHA256='YRtYT9RK8niUFjlWA5Zaa8B08hJxiK9Zf03aAW+9qxk=';
export const MODEL_HOSTS=['https://huggingface.co/*','https://*.cdn.hf.co/*','https://*.xethub.hf.co/*'];
export function webGpuConfig(wasmUrl:string):AppConfig {
  return {model_list:[{
    model:'https://huggingface.co/mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC/resolve/'+WEBGPU_REVISION+'/',
    model_id:WEBGPU_MODEL, model_lib:wasmUrl, vram_required_MB:944.62,
    low_resource_required:true, overrides:{context_window_size:4096},
    integrity:{model_lib:'sha256-'+WEBGPU_WASM_SHA256}
  }]};
}
