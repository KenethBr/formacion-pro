import * as fs from 'fs';
import * as path from 'path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';

interface OpenApiDoc {
  openapi: string;
  info: { title: string; version: string };
  paths: Record<string, Record<string, { security?: unknown[]; responses?: Record<string, unknown> }>>;
  components?: {
    securitySchemes?: Record<string, unknown>;
    schemas?: Record<string, unknown>;
  };
}

describe('OpenAPI 3.0 contract verification', () => {
  const specPath = path.join(__dirname, '../../docs/openapi.yaml');
  const doc = yaml.load(fs.readFileSync(specPath, 'utf-8')) as OpenApiDoc;

  it('declares OpenAPI 3.0.3 and CognitoJwt bearer scheme', () => {
    expect(doc.openapi).toBe('3.0.3');
    expect(doc.components?.securitySchemes?.CognitoJwt).toBeDefined();
    expect(doc.components?.schemas?.ProblemDetails).toBeDefined();
  });

  it('defines all required endpoints from project specification', () => {
    expect(doc.paths['/healthz']?.get).toBeDefined();
    expect(doc.paths['/workshops']?.get).toBeDefined();
    expect(doc.paths['/workshops']?.post).toBeDefined();
    expect(doc.paths['/workshops/{id}']?.get).toBeDefined();
    expect(doc.paths['/workshops/{id}']?.put).toBeDefined();
    expect(doc.paths['/workshops/{id}']?.delete).toBeDefined();
    expect(doc.paths['/workshops/{id}/register']?.post).toBeDefined();
    expect(doc.paths['/workshops/{id}/brochure-url']?.post).toBeDefined();
    expect(doc.paths['/me/registrations']?.get).toBeDefined();
  });

  it('protects admin and student mutation routes with CognitoJwt', () => {
    expect(doc.paths['/workshops'].post.security).toEqual([{ CognitoJwt: [] }]);
    expect(doc.paths['/workshops/{id}'].put.security).toEqual([{ CognitoJwt: [] }]);
    expect(doc.paths['/workshops/{id}'].delete.security).toEqual([{ CognitoJwt: [] }]);
    expect(doc.paths['/workshops/{id}/register'].post.security).toEqual([{ CognitoJwt: [] }]);
    expect(doc.paths['/me/registrations'].get.security).toEqual([{ CognitoJwt: [] }]);
  });

  it('keeps public catalog endpoints unauthenticated', () => {
    expect(doc.paths['/healthz'].get.security).toBeUndefined();
    expect(doc.paths['/workshops'].get.security).toBeUndefined();
    expect(doc.paths['/workshops/{id}'].get.security).toBeUndefined();
  });
});
