import type { Capture, FlowResult } from '../shared/protocol';
export function selectFlow(capture:Capture):FlowResult {
  return {captureId:capture.id,anchors:[],warnings:['Flow selection is not available yet.'],fullReadOnly:true};
}
