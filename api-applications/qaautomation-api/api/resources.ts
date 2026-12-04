import type { ApiClient } from '../../../api-framework/http/api-client.js';
import { ResourceApi } from './resource-api.js';

/** Factory for the playground's conventional CRUD resource routes. */
export function createResourcesApi(api: ApiClient) {
  return {
    users: new ResourceApi(api, 'users'),
    products: new ResourceApi(api, 'products'),
    orders: new ResourceApi(api, 'orders'),
    customers: new ResourceApi(api, 'customers'),
    employees: new ResourceApi(api, 'employees'),
    inventory: new ResourceApi(api, 'inventory'),
    payments: new ResourceApi(api, 'payments'),
    accounts: new ResourceApi(api, 'accounts'),
    patients: new ResourceApi(api, 'patients'),
    flights: new ResourceApi(api, 'flights'),
    books: new ResourceApi(api, 'books'),
    carts: new ResourceApi(api, 'carts'),
    notifications: new ResourceApi(api, 'notifications'),
    reports: new ResourceApi(api, 'reports'),
    webhooks: new ResourceApi(api, 'webhooks'),
  };
}
