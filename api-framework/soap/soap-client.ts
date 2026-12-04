import * as fs from 'node:fs';
import { XMLParser } from 'fast-xml-parser';
import type { APIResponse } from '@playwright/test';
import type { ApiClient } from '../http/api-client.js';

const SOAP_NAMESPACE = 'http://schemas.xmlsoap.org/soap/envelope/';

type XmlObject = Record<string, unknown>;
interface SoapOperationDefinition { action: string; requestElement: string; responseElement: string; }
export interface SoapFault { code: string; message: string; detail?: unknown; }
export interface SoapCallResult {
  httpStatus: number;
  action: string;
  response: APIResponse;
  operationPayload?: unknown;
  fault?: SoapFault;
}

/** SOAP 1.1 transport that derives actions and message elements from its pinned WSDL. */
export class SoapClient {
  private readonly parser = new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, attributeNamePrefix: '@_', parseTagValue: false, trimValues: true });
  private readonly operations: Map<string, SoapOperationDefinition>;
  private readonly serviceNamespace: string;
  private readonly endpointPath: string;
  private sessionId?: string;

  constructor(private readonly api: ApiClient, wsdlPath: string) {
    const wsdl = this.parser.parse(fs.readFileSync(wsdlPath, 'utf8')) as XmlObject;
    const definitions = wsdl.definitions as XmlObject | undefined;
    if (!definitions) throw new Error(`Invalid SOAP WSDL: ${wsdlPath}`);
    const targetNamespace = definitions['@_targetNamespace'];
    if (typeof targetNamespace !== 'string' || !targetNamespace) throw new Error(`SOAP WSDL has no targetNamespace: ${wsdlPath}`);
    this.serviceNamespace = targetNamespace;

    const service = asArray(definitions.service).find(value => (value as XmlObject)['@_name'] === 'SandboxService') as XmlObject | undefined;
    const port = asArray(service?.port)[0] as XmlObject | undefined;
    const address = port?.address as XmlObject | undefined;
    const endpoint = address?.['@_location'];
    if (typeof endpoint !== 'string') throw new Error(`SOAP WSDL has no SOAP address: ${wsdlPath}`);
    this.endpointPath = new URL(endpoint).pathname;
    const messages = new Map<string, string>();
    for (const messageValue of asArray(definitions.message)) {
      const message = messageValue as XmlObject;
      const part = asArray(message.part)[0] as XmlObject | undefined;
      if (typeof message['@_name'] === 'string' && typeof part?.['@_element'] === 'string') {
        messages.set(message['@_name'], part['@_element'].split(':').at(-1)!);
      }
    }

    const binding = asArray(definitions.binding).find(value => (value as XmlObject)['@_name'] === 'SandboxBinding') as XmlObject | undefined;
    const bindingActions = new Map<string, string>();
    for (const operationValue of asArray(binding?.operation)) {
      const operation = operationValue as XmlObject;
      const action = (operation.operation as XmlObject | undefined)?.['@_soapAction'];
      if (typeof operation['@_name'] === 'string' && typeof action === 'string') bindingActions.set(operation['@_name'], action);
    }

    const portType = asArray(definitions.portType).find(value => (value as XmlObject)['@_name'] === 'SandboxPortType') as XmlObject | undefined;
    this.operations = new Map();
    for (const operationValue of asArray(portType?.operation)) {
      const operation = operationValue as XmlObject;
      const name = operation['@_name'];
      const inputMessage = ((operation.input as XmlObject | undefined)?.['@_message'] as string | undefined)?.split(':').at(-1);
      const outputMessage = ((operation.output as XmlObject | undefined)?.['@_message'] as string | undefined)?.split(':').at(-1);
      const action = typeof name === 'string' ? bindingActions.get(name) : undefined;
      const requestElement = inputMessage ? messages.get(inputMessage) : undefined;
      const responseElement = outputMessage ? messages.get(outputMessage) : undefined;
      if (action && requestElement && responseElement) this.operations.set(action, { action, requestElement, responseElement });
    }
    if (this.operations.size === 0) throw new Error(`SOAP WSDL has no usable operations: ${wsdlPath}`);
  }

  get supportedOperations(): string[] { return [...this.operations.keys()]; }

  async call(action: string, fields: Record<string, string | number | boolean | undefined> = {}): Promise<SoapCallResult> {
    const operation = this.operations.get(action);
    if (!operation) throw new Error(`SOAP operation "${action}" is not declared in the configured WSDL.`);
    const elements = Object.entries(fields)
      .filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
      .map(([key, value]) => {
        if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) throw new Error(`Invalid XML field name "${key}" in SOAP request.`);
        return `<${key}>${escapeXml(String(value))}</${key}>`;
      }).join('');
    const envelope = `<?xml version="1.0" encoding="UTF-8"?><soap:Envelope xmlns:soap="${SOAP_NAMESPACE}" xmlns:tns="${escapeXml(this.serviceNamespace)}"><soap:Header/><soap:Body><tns:${operation.requestElement}>${elements}</tns:${operation.requestElement}></soap:Body></soap:Envelope>`;
    const headers: Record<string, string> = {
      'content-type': 'text/xml; charset=utf-8',
      accept: 'text/xml',
      soapaction: action,
    };
    if (this.sessionId) headers['x-session-id'] = this.sessionId;
    const response = await this.api.post(this.endpointPath, { data: envelope, headers });
    const sessionId = response.headers()['x-session-id'];
    if (sessionId) this.sessionId = sessionId;

    const text = await response.text();
    let parsed: XmlObject;
    try { parsed = this.parser.parse(text) as XmlObject; }
    catch { throw new Error(`SOAP ${action} returned malformed XML (HTTP ${response.status()}).`); }
    const envelopeRoot = parsed.Envelope as XmlObject | undefined;
    if (!envelopeRoot) throw new Error(`SOAP ${action} response has no SOAP Envelope (HTTP ${response.status()}).`);
    const body = envelopeRoot.Body as XmlObject | undefined;
    if (!body) throw new Error(`SOAP ${action} response has no SOAP Body (HTTP ${response.status()}).`);
    const faultValue = body.Fault as XmlObject | undefined;
    if (faultValue) {
      const detail = faultValue.detail ?? faultValue.Detail;
      return {
        httpStatus: response.status(), action, response,
        fault: {
          code: textValue(faultValue.faultcode ?? faultValue.Code),
          message: textValue(faultValue.faultstring ?? faultValue.Reason),
          ...(detail === undefined ? {} : { detail }),
        },
      };
    }
    if (!(operation.responseElement in body)) {
      throw new Error(`SOAP ${action} response is missing <${operation.responseElement}> (HTTP ${response.status()}).`);
    }
    return { httpStatus: response.status(), action, response, operationPayload: body[operation.responseElement] };
  }
}

function asArray(value: unknown): unknown[] { return value === undefined ? [] : Array.isArray(value) ? value : [value]; }
function textValue(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value && typeof value === 'object') {
    const object = value as XmlObject;
    const nested = object.Text ?? object.text ?? object.Value ?? object.value;
    if (nested !== undefined) return textValue(nested);
  }
  return '';
}
function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}
