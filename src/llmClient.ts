import axios, { AxiosInstance } from 'axios';
import { LLMRequestOptions } from './types';

/**
 * 通用 OpenAI 兼容协议 LLM 客户端。
 * 支持 OpenAI / Azure / DeepSeek / 混元（HunYuan）/ 任意自定义 OpenAI 兼容端点。
 */
export class LLMClient {
  private http: AxiosInstance;

  constructor(private opts: LLMRequestOptions) {
    this.http = axios.create({
      baseURL: opts.apiBaseUrl.replace(/\/$/, ''),
      timeout: 120_000,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opts.apiKey}`
      }
    });
  }

  /**
   * 调用 Chat Completions 接口，返回模型文本内容
   */
  async chat(): Promise<string> {
    const payload = {
      model: this.opts.model,
      temperature: this.opts.temperature,
      max_tokens: this.opts.maxTokens,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: this.opts.systemPrompt },
        { role: 'user', content: this.opts.userPrompt }
      ]
    };

    try {
      const resp = await this.http.post('/chat/completions', payload, {
        signal: this.opts.signal as AbortSignal | undefined
      });
      const content: string | undefined = resp.data?.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('LLM 返回内容为空');
      }
      return content;
    } catch (err: any) {
      // 部分服务不支持 response_format，回退再试一次
      if (
        err?.response?.status === 400 &&
        String(err?.response?.data ?? '').includes('response_format')
      ) {
        const { response_format, ...rest } = payload as any;
        const retry = await this.http.post('/chat/completions', rest, {
          signal: this.opts.signal as AbortSignal | undefined
        });
        const content: string | undefined = retry.data?.choices?.[0]?.message?.content;
        if (!content) {
          throw new Error('LLM 返回内容为空');
        }
        return content;
      }
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.statusText ||
        err?.message ||
        '未知错误';
      throw new Error(`LLM 请求失败：${msg}`);
    }
  }
}
