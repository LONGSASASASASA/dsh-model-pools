'use strict';

const PLUGIN_ID = 'dsh-model-pools';
const VERSION = '0.4.0';
const RPC_PATH = '/dsh-model-pools/rpc';
const DEFAULT_FAILURES_BEFORE_SWITCH = 2;

const METHODS = Object.freeze({
  STATE: 'state',
  CATALOG: 'catalog',
  SELECT_POOL: 'selectPool',
  CLEAR_POOL: 'clearPool',
  SAVE_POOL: 'savePool',
  DELETE_POOL: 'deletePool',
  RESET_POOLS: 'resetPools',
});

module.exports = {
  PLUGIN_ID,
  VERSION,
  RPC_PATH,
  DEFAULT_FAILURES_BEFORE_SWITCH,
  METHODS,
};
