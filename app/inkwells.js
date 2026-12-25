let wasm_bindgen = (function(exports) {
    let script_src;
    if (typeof document !== 'undefined' && document.currentScript !== null) {
        script_src = new URL(document.currentScript.src, location.href).toString();
    }

    /**
     * Establishes a binding between an external Pdfium WASM module and `pdfium-render`'s WASM module.
     * This function should be called from Javascript once the external Pdfium WASM module has been loaded
     * into the browser. It is essential that this function is called _before_ initializing
     * `pdfium-render` from within Rust code. For an example, see:
     * <https://github.com/ajrcarey/pdfium-render/blob/master/examples/index.html>
     * @param {any} pdfium_wasm_module
     * @param {any} local_wasm_module
     * @param {boolean} debug
     * @returns {boolean}
     */
    function initialize_pdfium_render(pdfium_wasm_module, local_wasm_module, debug) {
        const ret = wasm.initialize_pdfium_render(pdfium_wasm_module, local_wasm_module, debug);
        return ret !== 0;
    }
    exports.initialize_pdfium_render = initialize_pdfium_render;

    /**
     * The page is in front again, and winit does not know it (app.js, "Keyboard")
     */
    function inkwells_awake() {
        wasm.inkwells_awake();
    }
    exports.inkwells_awake = inkwells_awake;

    /**
     * @param {boolean} allowed
     * @param {Uint8Array | number[] | null} [image]
     */
    function inkwells_clipboard(allowed, image) {
        const val2 = +allowed;
        var ptr0 = isLikeNone(image) ? 0 : passArray8ToWasm0(image, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        wasm.inkwells_clipboard(val2, ptr0, len0);
    }
    exports.inkwells_clipboard = inkwells_clipboard;

    /**
     * What the page kept of a crash (app.js, "Trouble")
     * @param {string} report
     */
    function inkwells_crashed(report) {
        const ptr0 = passStringToWasm0(report, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.inkwells_crashed(ptr0, len0);
    }
    exports.inkwells_crashed = inkwells_crashed;

    /**
     * @param {string[]} files
     */
    function inkwells_dropped(files) {
        const ptr0 = passArrayJsValueToWasm0(files, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.inkwells_dropped(ptr0, len0);
    }
    exports.inkwells_dropped = inkwells_dropped;

    /**
     * @param {string} key
     * @param {string} value
     */
    function inkwells_env(key, value) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(key, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(value, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        wasm.inkwells_env(ptr0, len0, ptr1, len1);
    }
    exports.inkwells_env = inkwells_env;

    /**
     * The database did not take them (full, or closed by the system): they come again with the next call
     * @param {string[]} paths
     */
    function inkwells_fs_again(paths) {
        const ptr0 = passArrayJsValueToWasm0(paths, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.inkwells_fs_again(ptr0, len0);
    }
    exports.inkwells_fs_again = inkwells_fs_again;

    /**
     * What changed since the last call: [path, Uint8Array | null (a folder) | undefined (gone), modified] each
     * @returns {Array<any>}
     */
    function inkwells_fs_changes() {
        const ret = wasm.inkwells_fs_changes();
        return ret;
    }
    exports.inkwells_fs_changes = inkwells_fs_changes;

    /**
     * @param {string} path
     * @returns {boolean}
     */
    function inkwells_fs_has(path) {
        const ptr0 = passStringToWasm0(path, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.inkwells_fs_has(ptr0, len0);
        return ret !== 0;
    }
    exports.inkwells_fs_has = inkwells_fs_has;

    /**
     * A file that is to go into the database too, with the folders above it; one that is there stays
     * @param {string} path
     * @param {Uint8Array | number[]} data
     * @param {number} modified
     */
    function inkwells_fs_new(path, data, modified) {
        const val3 = +modified;
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(path, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passArray8ToWasm0(data, wasm.__wbindgen_malloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        wasm.inkwells_fs_new(ptr0, len0, ptr1, len1, val3);
    }
    exports.inkwells_fs_new = inkwells_fs_new;

    /**
     * A file from the database (`data` absent: a folder), before the app starts
     * @param {string} path
     * @param {Uint8Array | number[] | null | undefined} data
     * @param {number} modified
     */
    function inkwells_fs_put(path, data, modified) {
        const val3 = +modified;
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(path, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = isLikeNone(data) ? 0 : passArray8ToWasm0(data, wasm.__wbindgen_malloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        wasm.inkwells_fs_put(ptr0, len0, ptr1, len1, val3);
    }
    exports.inkwells_fs_put = inkwells_fs_put;

    function inkwells_leave() {
        wasm.inkwells_leave();
    }
    exports.inkwells_leave = inkwells_leave;

    /**
     * A paste of the browser. Its text the page keeps (inkwellsPasted)
     * @param {Uint8Array | number[] | null} [image]
     * @returns {boolean}
     */
    function inkwells_paste(image) {
        var ptr0 = isLikeNone(image) ? 0 : passArray8ToWasm0(image, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.inkwells_paste(ptr0, len0);
        return ret !== 0;
    }
    exports.inkwells_paste = inkwells_paste;

    /**
     * The chosen files lie in memory now (none: cancelled)
     * @param {string[]} files
     */
    function inkwells_picked(files) {
        const ptr0 = passArrayJsValueToWasm0(files, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.inkwells_picked(ptr0, len0);
    }
    exports.inkwells_picked = inkwells_picked;

    function inkwells_points_done() {
        wasm.inkwells_points_done();
    }
    exports.inkwells_points_done = inkwells_points_done;

    function inkwells_settle() {
        wasm.inkwells_settle();
    }
    exports.inkwells_settle = inkwells_settle;

    /**
     * Do the keys go to the sheet? Then a copy is ours too (app.js)
     * @returns {boolean}
     */
    function inkwells_sheet() {
        const ret = wasm.inkwells_sheet();
        return ret !== 0;
    }
    exports.inkwells_sheet = inkwells_sheet;

    /**
     * Once the files are there. Does not return: the event loop goes on by itself
     */
    function inkwells_start() {
        wasm.inkwells_start();
    }
    exports.inkwells_start = inkwells_start;

    /**
     * The page brings an event as it would stand in the stream; without text the stream is over
     * @param {number} id
     * @param {string | null} [text]
     */
    function inkwells_stream(id, text) {
        const val2 = +id;
        var ptr0 = isLikeNone(text) ? 0 : passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len0 = WASM_VECTOR_LEN;
        wasm.inkwells_stream(val2, ptr0, len0);
    }
    exports.inkwells_stream = inkwells_stream;

    /**
     * A worker's whole life
     */
    function inkwells_worker() {
        wasm.inkwells_worker();
    }
    exports.inkwells_worker = inkwells_worker;

    /**
     * The worker with pdfium waits for its one thread
     */
    function inkwells_worker_pdf() {
        wasm.inkwells_worker_pdf();
    }
    exports.inkwells_worker_pdf = inkwells_worker_pdf;

    /**
     * The first workers, before the app starts
     * @param {number} n
     */
    function inkwells_workers_first(n) {
        wasm.inkwells_workers_first(n);
    }
    exports.inkwells_workers_first = inkwells_workers_first;

    /**
     * How many already wait
     * @returns {number}
     */
    function inkwells_workers_ready() {
        const ret = wasm.inkwells_workers_ready();
        return ret >>> 0;
    }
    exports.inkwells_workers_ready = inkwells_workers_ready;

    /**
     * A callback function that can be invoked by Pdfium's `FPDF_LoadCustomDocument()` function,
     * wrapping around `crate::utils::files::read_block_from_callback()` to shuffle data buffers
     * from our WASM memory heap to Pdfium's WASM memory heap as they are loaded.
     * @param {number} param
     * @param {number} position
     * @param {number} pBuf
     * @param {number} size
     * @returns {number}
     */
    function read_block_from_callback_wasm(param, position, pBuf, size) {
        const ret = wasm.read_block_from_callback_wasm(param, position, pBuf, size);
        return ret;
    }
    exports.read_block_from_callback_wasm = read_block_from_callback_wasm;

    /**
     * A callback function that can be invoked by Pdfium's `FPDF_SaveAsCopy()` and `FPDF_SaveWithVersion()`
     * functions, wrapping around `crate::utils::files::write_block_from_callback()` to shuffle data buffers
     * from Pdfium's WASM memory heap to our WASM memory heap as they are written.
     * @param {number} param
     * @param {number} buf
     * @param {number} size
     * @returns {number}
     */
    function write_block_from_callback_wasm(param, buf, size) {
        const ret = wasm.write_block_from_callback_wasm(param, buf, size);
        return ret;
    }
    exports.write_block_from_callback_wasm = write_block_from_callback_wasm;
    function __wbg_get_imports(memory) {
        const import0 = {
            __proto__: null,
            __wbg_Window_0a3317a0ead8de46: function(arg0) {
                const ret = arg0.Window;
                return ret;
            },
            __wbg___wbindgen_boolean_get_4f1baf9a00be3c74: function(arg0) {
                const v = arg0;
                const ret = typeof(v) === 'boolean' ? v : undefined;
                return isLikeNone(ret) ? 0xFFFFFF : ret ? 1 : 0;
            },
            __wbg___wbindgen_debug_string_f249a2a76caa9a55: function(arg0, arg1) {
                const ret = debugString(arg1);
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg___wbindgen_is_function_741ff2bb612836f5: function(arg0) {
                const ret = typeof(arg0) === 'function';
                return ret;
            },
            __wbg___wbindgen_is_object_8b968c3ab8e96595: function(arg0) {
                const val = arg0;
                const ret = typeof(val) === 'object' && val !== null;
                return ret;
            },
            __wbg___wbindgen_is_string_fc456fee5d3317de: function(arg0) {
                const ret = typeof(arg0) === 'string';
                return ret;
            },
            __wbg___wbindgen_is_undefined_be5b34249ff1fc15: function(arg0) {
                const ret = arg0 === undefined;
                return ret;
            },
            __wbg___wbindgen_jsval_eq_38d7bfbe4cc84039: function(arg0, arg1) {
                const ret = arg0 === arg1;
                return ret;
            },
            __wbg___wbindgen_memory_17a1178bc3328ea3: function() {
                const ret = wasm.memory;
                return ret;
            },
            __wbg___wbindgen_number_get_934b640d0889af78: function(arg0, arg1) {
                const obj = arg1;
                const ret = typeof(obj) === 'number' ? obj : undefined;
                getDataViewMemory0().setFloat64((arg0 >>> 0) + 8 * 1, isLikeNone(ret) ? 0 : ret, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, !isLikeNone(ret), true);
            },
            __wbg___wbindgen_rethrow_d953c34c2e20677f: function(arg0) {
                throw arg0;
            },
            __wbg___wbindgen_string_get_7ce8eee7fd327545: function(arg0, arg1) {
                const obj = arg1;
                const ret = typeof(obj) === 'string' ? obj : undefined;
                var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                var len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                throw new Error(v0);
            },
            __wbg__wbg_cb_unref_09736879a3f67559: function(arg0) {
                arg0._wbg_cb_unref();
            },
            __wbg_abort_f8d1589eb0c65ee2: function(arg0) {
                arg0.abort();
            },
            __wbg_activeElement_6c30fe7fda33ef51: function(arg0) {
                const ret = arg0.activeElement;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_activeTexture_45b425a49df733ce: function(arg0, arg1) {
                arg0.activeTexture(arg1 >>> 0);
            },
            __wbg_activeTexture_89cef8c297ad0698: function(arg0, arg1) {
                arg0.activeTexture(arg1 >>> 0);
            },
            __wbg_addEventListener_847fd86b8c33ec43: function() { return handleError(function (arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                arg0.addEventListener(v0, arg3);
            }, arguments); },
            __wbg_addListener_2b9e33a7d961fe62: function() { return handleError(function (arg0, arg1) {
                arg0.addListener(arg1);
            }, arguments); },
            __wbg_altKey_423da1d67b588078: function(arg0) {
                const ret = arg0.altKey;
                return ret;
            },
            __wbg_altKey_f158b37d4bccf5ff: function(arg0) {
                const ret = arg0.altKey;
                return ret;
            },
            __wbg_animate_8f41e2f47c7d04ab: function(arg0, arg1, arg2) {
                const ret = arg0.animate(arg1, arg2);
                return ret;
            },
            __wbg_appendChild_dbf7ad2f48413560: function() { return handleError(function (arg0, arg1) {
                const ret = arg0.appendChild(arg1);
                return ret;
            }, arguments); },
            __wbg_apply_bfe2b07b146427e2: function() { return handleError(function (arg0, arg1, arg2) {
                const ret = arg0.apply(arg1, arg2);
                return ret;
            }, arguments); },
            __wbg_async_d07a488424b248e8: function(arg0) {
                const ret = arg0.async;
                return ret;
            },
            __wbg_attachShader_3ed301cc92db59f6: function(arg0, arg1, arg2) {
                arg0.attachShader(arg1, arg2);
            },
            __wbg_attachShader_817dcec9e79fd18f: function(arg0, arg1, arg2) {
                arg0.attachShader(arg1, arg2);
            },
            __wbg_before_d31332438b4f2366: function() { return handleError(function (arg0, arg1) {
                arg0.before(arg1);
            }, arguments); },
            __wbg_bindAttribLocation_40c41e6185822b52: function(arg0, arg1, arg2, arg3, arg4) {
                var v0 = getCachedStringFromWasm0(arg3, arg4);
                arg0.bindAttribLocation(arg1, arg2 >>> 0, v0);
            },
            __wbg_bindAttribLocation_b51bf2d65ded8f70: function(arg0, arg1, arg2, arg3, arg4) {
                var v0 = getCachedStringFromWasm0(arg3, arg4);
                arg0.bindAttribLocation(arg1, arg2 >>> 0, v0);
            },
            __wbg_bindBuffer_b3bb001fdbee089a: function(arg0, arg1, arg2) {
                arg0.bindBuffer(arg1 >>> 0, arg2);
            },
            __wbg_bindBuffer_cbc9075f76fffa51: function(arg0, arg1, arg2) {
                arg0.bindBuffer(arg1 >>> 0, arg2);
            },
            __wbg_bindFramebuffer_79534f24b57b7b95: function(arg0, arg1, arg2) {
                arg0.bindFramebuffer(arg1 >>> 0, arg2);
            },
            __wbg_bindFramebuffer_b245cd93a150dd96: function(arg0, arg1, arg2) {
                arg0.bindFramebuffer(arg1 >>> 0, arg2);
            },
            __wbg_bindRenderbuffer_3458a69a6dc55057: function(arg0, arg1, arg2) {
                arg0.bindRenderbuffer(arg1 >>> 0, arg2);
            },
            __wbg_bindRenderbuffer_612f27d9b3b97b9f: function(arg0, arg1, arg2) {
                arg0.bindRenderbuffer(arg1 >>> 0, arg2);
            },
            __wbg_bindTexture_6f822943b2790466: function(arg0, arg1, arg2) {
                arg0.bindTexture(arg1 >>> 0, arg2);
            },
            __wbg_bindTexture_a23350e1b573ddfd: function(arg0, arg1, arg2) {
                arg0.bindTexture(arg1 >>> 0, arg2);
            },
            __wbg_bindVertexArrayOES_5161c1f5b1fea3f9: function(arg0, arg1) {
                arg0.bindVertexArrayOES(arg1);
            },
            __wbg_bindVertexArray_cc64c48bf67ab8d4: function(arg0, arg1) {
                arg0.bindVertexArray(arg1);
            },
            __wbg_blendFuncSeparate_6db2212299fd7f1e: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.blendFuncSeparate(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0, arg4 >>> 0);
            },
            __wbg_blendFuncSeparate_eb9098d760f4a25c: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.blendFuncSeparate(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0, arg4 >>> 0);
            },
            __wbg_blockSize_4a396ef99671a8a3: function(arg0) {
                const ret = arg0.blockSize;
                return ret;
            },
            __wbg_body_5f971cbc6950ca4f: function(arg0) {
                const ret = arg0.body;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_brand_f6daadda82638256: function(arg0, arg1) {
                const ret = arg1.brand;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_brands_2780bfb7d7c2c92d: function(arg0) {
                const ret = arg0.brands;
                return ret;
            },
            __wbg_bufferData_2fb8740d60478bf0: function(arg0, arg1, arg2, arg3) {
                arg0.bufferData(arg1 >>> 0, arg2, arg3 >>> 0);
            },
            __wbg_bufferData_9eb9c4c5053ac480: function(arg0, arg1, arg2, arg3) {
                arg0.bufferData(arg1 >>> 0, arg2, arg3 >>> 0);
            },
            __wbg_buffer_0eaa216bac6b8749: function(arg0) {
                const ret = arg0.buffer;
                return ret;
            },
            __wbg_button_653210370515dd71: function(arg0) {
                const ret = arg0.button;
                return ret;
            },
            __wbg_buttons_6c3569a451cd3176: function(arg0) {
                const ret = arg0.buttons;
                return ret;
            },
            __wbg_call_a410eb4b59ed5965: function() { return handleError(function (arg0, arg1, arg2) {
                const ret = arg0.call(arg1, arg2);
                return ret;
            }, arguments); },
            __wbg_cancelAnimationFrame_c0d19c5f7cfd7aae: function() { return handleError(function (arg0, arg1) {
                arg0.cancelAnimationFrame(arg1);
            }, arguments); },
            __wbg_cancelIdleCallback_ed6031e1cbe9b149: function(arg0, arg1) {
                arg0.cancelIdleCallback(arg1 >>> 0);
            },
            __wbg_cancel_65f38182e2eeac5c: function(arg0) {
                arg0.cancel();
            },
            __wbg_catch_fd4c7ea14fde9d83: function(arg0, arg1) {
                const ret = arg0.catch(arg1);
                return ret;
            },
            __wbg_checkFramebufferStatus_03ce134350260eda: function(arg0, arg1) {
                const ret = arg0.checkFramebufferStatus(arg1 >>> 0);
                return ret;
            },
            __wbg_checkFramebufferStatus_a2495685980e489c: function(arg0, arg1) {
                const ret = arg0.checkFramebufferStatus(arg1 >>> 0);
                return ret;
            },
            __wbg_clearColor_0a9b08857907c212: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.clearColor(arg1, arg2, arg3, arg4);
            },
            __wbg_clearColor_195b5a731bca5836: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.clearColor(arg1, arg2, arg3, arg4);
            },
            __wbg_clearStencil_29f687031586f5e6: function(arg0, arg1) {
                arg0.clearStencil(arg1);
            },
            __wbg_clearStencil_59a8a925116b24ec: function(arg0, arg1) {
                arg0.clearStencil(arg1);
            },
            __wbg_clearTimeout_fd2c5dfcf4c67f84: function(arg0, arg1) {
                arg0.clearTimeout(arg1);
            },
            __wbg_clear_3ffa1ed794f92a04: function(arg0, arg1) {
                arg0.clear(arg1 >>> 0);
            },
            __wbg_clear_ccb3d618da90fea3: function(arg0, arg1) {
                arg0.clear(arg1 >>> 0);
            },
            __wbg_clientHeight_b40e8971aed9fa2b: function(arg0) {
                const ret = arg0.clientHeight;
                return ret;
            },
            __wbg_clientWidth_269ea87f17b863bf: function(arg0) {
                const ret = arg0.clientWidth;
                return ret;
            },
            __wbg_clipboardData_40289949920202d6: function(arg0) {
                const ret = arg0.clipboardData;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_close_ba88eb9a9b3180c7: function(arg0) {
                arg0.close();
            },
            __wbg_code_f0359f3273037430: function(arg0, arg1) {
                const ret = arg1.code;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_colorMask_24c1b6c3ec53f8c8: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.colorMask(arg1 !== 0, arg2 !== 0, arg3 !== 0, arg4 !== 0);
            },
            __wbg_colorMask_cfc2d619716d01ed: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.colorMask(arg1 !== 0, arg2 !== 0, arg3 !== 0, arg4 !== 0);
            },
            __wbg_compileShader_11eb6754e9b15970: function(arg0, arg1) {
                arg0.compileShader(arg1);
            },
            __wbg_compileShader_54c3771819e6caba: function(arg0, arg1) {
                arg0.compileShader(arg1);
            },
            __wbg_contains_743aa7c94499c269: function(arg0, arg1) {
                const ret = arg0.contains(arg1);
                return ret;
            },
            __wbg_contentRect_efd2ab04babd2afb: function(arg0) {
                const ret = arg0.contentRect;
                return ret;
            },
            __wbg_copyTexSubImage2D_0cc80bc35bca1d8e: function(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8) {
                arg0.copyTexSubImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5, arg6, arg7, arg8);
            },
            __wbg_copyTexSubImage2D_be50078e0f0575f1: function(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8) {
                arg0.copyTexSubImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5, arg6, arg7, arg8);
            },
            __wbg_createBuffer_2c27ad5f899d418d: function(arg0) {
                const ret = arg0.createBuffer();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createBuffer_ca6ca40e9fb13678: function(arg0) {
                const ret = arg0.createBuffer();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createElement_de4a31ed2fb252be: function() { return handleError(function (arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.createElement(v0);
                return ret;
            }, arguments); },
            __wbg_createFramebuffer_cdf686778c61014d: function(arg0) {
                const ret = arg0.createFramebuffer();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createFramebuffer_f52399034cb1a200: function(arg0) {
                const ret = arg0.createFramebuffer();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createImageBitmap_0594d0c3efb8f726: function() { return handleError(function (arg0, arg1, arg2) {
                const ret = arg0.createImageBitmap(arg1, arg2);
                return ret;
            }, arguments); },
            __wbg_createObjectURL_45693a1454d24dac: function() { return handleError(function (arg0, arg1) {
                const ret = URL.createObjectURL(arg1);
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            }, arguments); },
            __wbg_createProgram_de0881c688a8e43b: function(arg0) {
                const ret = arg0.createProgram();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createProgram_ea784724f6f0074f: function(arg0) {
                const ret = arg0.createProgram();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createRenderbuffer_19c2eec619a37a15: function(arg0) {
                const ret = arg0.createRenderbuffer();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createRenderbuffer_e45c14c918a72668: function(arg0) {
                const ret = arg0.createRenderbuffer();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createShader_9754a1e4ef374e84: function(arg0, arg1) {
                const ret = arg0.createShader(arg1 >>> 0);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createShader_d2d90020273cef2b: function(arg0, arg1) {
                const ret = arg0.createShader(arg1 >>> 0);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createTexture_3287f26407473071: function(arg0) {
                const ret = arg0.createTexture();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createTexture_eec9a1994aabeca7: function(arg0) {
                const ret = arg0.createTexture();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createVertexArrayOES_3eaf087ef22da1cb: function(arg0) {
                const ret = arg0.createVertexArrayOES();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_createVertexArray_1293d2ffa8346be2: function(arg0) {
                const ret = arg0.createVertexArray();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_ctrlKey_97b77227d0599549: function(arg0) {
                const ret = arg0.ctrlKey;
                return ret;
            },
            __wbg_ctrlKey_b7978e4cf78dc62b: function(arg0) {
                const ret = arg0.ctrlKey;
                return ret;
            },
            __wbg_cullFace_208151a46885a1fa: function(arg0, arg1) {
                arg0.cullFace(arg1 >>> 0);
            },
            __wbg_cullFace_9eaca57652d7ed37: function(arg0, arg1) {
                arg0.cullFace(arg1 >>> 0);
            },
            __wbg_data_6419bc2d9a3951a4: function(arg0, arg1) {
                const ret = arg1.data;
                var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                var len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_data_6d94f1893c1a6f56: function(arg0) {
                const ret = arg0.data;
                return ret;
            },
            __wbg_data_fb9a3ebd8ff4b3fd: function(arg0, arg1) {
                const ret = arg1.data;
                var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                var len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_dataset_b38c5ffe3d929f5d: function(arg0) {
                const ret = arg0.dataset;
                return ret;
            },
            __wbg_decode_66d3b657c3805291: function() { return handleError(function (arg0, arg1, arg2, arg3) {
                const ret = arg1.decode(getArrayU8FromWasm0(arg2, arg3));
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            }, arguments); },
            __wbg_decode_7bb84b72e1772cfe: function(arg0) {
                const ret = arg0.decode();
                return ret;
            },
            __wbg_deleteBuffer_673584ba5a55669d: function(arg0, arg1) {
                arg0.deleteBuffer(arg1);
            },
            __wbg_deleteBuffer_ffa760fd3b0b5ef1: function(arg0, arg1) {
                arg0.deleteBuffer(arg1);
            },
            __wbg_deleteFramebuffer_0ec884f89db72a3e: function(arg0, arg1) {
                arg0.deleteFramebuffer(arg1);
            },
            __wbg_deleteFramebuffer_ffdb1bee4c92ae4c: function(arg0, arg1) {
                arg0.deleteFramebuffer(arg1);
            },
            __wbg_deleteProgram_8c38fff0f4a88dea: function(arg0, arg1) {
                arg0.deleteProgram(arg1);
            },
            __wbg_deleteProgram_c07d952a1b0c1cb6: function(arg0, arg1) {
                arg0.deleteProgram(arg1);
            },
            __wbg_deleteRenderbuffer_3a6e1676ab926e0f: function(arg0, arg1) {
                arg0.deleteRenderbuffer(arg1);
            },
            __wbg_deleteRenderbuffer_895ff607251243a9: function(arg0, arg1) {
                arg0.deleteRenderbuffer(arg1);
            },
            __wbg_deleteShader_320530dd636bc187: function(arg0, arg1) {
                arg0.deleteShader(arg1);
            },
            __wbg_deleteShader_ac74568b64a1c3c7: function(arg0, arg1) {
                arg0.deleteShader(arg1);
            },
            __wbg_deleteTexture_1653a9994a44215e: function(arg0, arg1) {
                arg0.deleteTexture(arg1);
            },
            __wbg_deleteTexture_89bd1d49ae4fb309: function(arg0, arg1) {
                arg0.deleteTexture(arg1);
            },
            __wbg_deleteVertexArrayOES_2214ecdf65be031d: function(arg0, arg1) {
                arg0.deleteVertexArrayOES(arg1);
            },
            __wbg_deleteVertexArray_2589b74b67ba20c8: function(arg0, arg1) {
                arg0.deleteVertexArray(arg1);
            },
            __wbg_deltaMode_d2ba7673c0228446: function(arg0) {
                const ret = arg0.deltaMode;
                return ret;
            },
            __wbg_deltaX_6ad2483f3f4c0349: function(arg0) {
                const ret = arg0.deltaX;
                return ret;
            },
            __wbg_deltaY_37dc0a54748a91f4: function(arg0) {
                const ret = arg0.deltaY;
                return ret;
            },
            __wbg_detachShader_c85365fd7844e9b3: function(arg0, arg1, arg2) {
                arg0.detachShader(arg1, arg2);
            },
            __wbg_detachShader_f1bbf36cb414e038: function(arg0, arg1, arg2) {
                arg0.detachShader(arg1, arg2);
            },
            __wbg_devicePixelContentBoxSize_762c920a20c8b97f: function(arg0) {
                const ret = arg0.devicePixelContentBoxSize;
                return ret;
            },
            __wbg_devicePixelRatio_90ee4024cee5d5f4: function(arg0) {
                const ret = arg0.devicePixelRatio;
                return ret;
            },
            __wbg_disableVertexAttribArray_011898581287ef1e: function(arg0, arg1) {
                arg0.disableVertexAttribArray(arg1 >>> 0);
            },
            __wbg_disableVertexAttribArray_5c66375eba552ee7: function(arg0, arg1) {
                arg0.disableVertexAttribArray(arg1 >>> 0);
            },
            __wbg_disable_2ead6c11cefd0322: function(arg0, arg1) {
                arg0.disable(arg1 >>> 0);
            },
            __wbg_disable_8a9e81e6d64d046b: function(arg0, arg1) {
                arg0.disable(arg1 >>> 0);
            },
            __wbg_disconnect_098ee921e4c012a2: function(arg0) {
                arg0.disconnect();
            },
            __wbg_disconnect_cfb0d06aca1c1b50: function(arg0) {
                arg0.disconnect();
            },
            __wbg_documentElement_5e44e37dd0181a81: function(arg0) {
                const ret = arg0.documentElement;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_document_3b5c3071b43e97ee: function(arg0) {
                const ret = arg0.document;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_done_57e08d0be6e30c02: function(arg0) {
                const ret = arg0.done;
                return ret;
            },
            __wbg_drawArrays_a9c18db2e94f4a82: function(arg0, arg1, arg2, arg3) {
                arg0.drawArrays(arg1 >>> 0, arg2, arg3);
            },
            __wbg_drawArrays_fe5a51410bfabb5b: function(arg0, arg1, arg2, arg3) {
                arg0.drawArrays(arg1 >>> 0, arg2, arg3);
            },
            __wbg_drawElements_c70e0887282fa70e: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.drawElements(arg1 >>> 0, arg2, arg3 >>> 0, arg4);
            },
            __wbg_drawElements_d76df94ac144b73b: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.drawElements(arg1 >>> 0, arg2, arg3 >>> 0, arg4);
            },
            __wbg_enableVertexAttribArray_d485706ade6bebf8: function(arg0, arg1) {
                arg0.enableVertexAttribArray(arg1 >>> 0);
            },
            __wbg_enableVertexAttribArray_eeecc6185af24227: function(arg0, arg1) {
                arg0.enableVertexAttribArray(arg1 >>> 0);
            },
            __wbg_enable_c3c00565c89d3175: function(arg0, arg1) {
                arg0.enable(arg1 >>> 0);
            },
            __wbg_enable_e955d456ef6b93f7: function(arg0, arg1) {
                arg0.enable(arg1 >>> 0);
            },
            __wbg_encodeURIComponent_e6a489e9205193e6: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = encodeURIComponent(v0);
                const ptr2 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len2 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len2, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr2, true);
            },
            __wbg_error_1b9862ba46aa0935: function(arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                console.error(v0);
            },
            __wbg_error_757e9472f8410341: function(arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                if (arg0 !== 0) { wasm.__wbindgen_free(arg0, arg1, 1); }
                console.error(v0);
            },
            __wbg_error_9b95f63d905893d2: function(arg0, arg1) {
                console.error(arg0, arg1);
            },
            __wbg_exitFullscreen_794b11803d43004f: function(arg0) {
                arg0.exitFullscreen();
            },
            __wbg_fillText_89d353a9ad9f4a1a: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                arg0.fillText(v0, arg3, arg4);
            }, arguments); },
            __wbg_focus_d5e2fdbdb56416f0: function() { return handleError(function (arg0) {
                arg0.focus();
            }, arguments); },
            __wbg_framebufferRenderbuffer_1c89563506a7d0ac: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.framebufferRenderbuffer(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0, arg4);
            },
            __wbg_framebufferRenderbuffer_ffaba93222aea77c: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.framebufferRenderbuffer(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0, arg4);
            },
            __wbg_framebufferTexture2D_2c69ac0ce67faf7d: function(arg0, arg1, arg2, arg3, arg4, arg5) {
                arg0.framebufferTexture2D(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0, arg4, arg5);
            },
            __wbg_framebufferTexture2D_b6250a0c37eb48c2: function(arg0, arg1, arg2, arg3, arg4, arg5) {
                arg0.framebufferTexture2D(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0, arg4, arg5);
            },
            __wbg_from_eac91875c8a5ffa4: function(arg0) {
                const ret = Array.from(arg0);
                return ret;
            },
            __wbg_frontFace_124bb11a73cc0dd1: function(arg0, arg1) {
                arg0.frontFace(arg1 >>> 0);
            },
            __wbg_frontFace_8bbd77ca3b8f90a6: function(arg0, arg1) {
                arg0.frontFace(arg1 >>> 0);
            },
            __wbg_fullscreenElement_ecd845ac09ed38dc: function(arg0) {
                const ret = arg0.fullscreenElement;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_generateMipmap_41bc066b35a6cd3d: function(arg0, arg1) {
                arg0.generateMipmap(arg1 >>> 0);
            },
            __wbg_generateMipmap_e1a3b00736bb27bf: function(arg0, arg1) {
                arg0.generateMipmap(arg1 >>> 0);
            },
            __wbg_getAllResponseHeaders_7a4942e43031efbb: function() { return handleError(function (arg0, arg1) {
                const ret = arg1.getAllResponseHeaders();
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            }, arguments); },
            __wbg_getAttribute_c7b80d4010284561: function(arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg2, arg3);
                const ret = arg1.getAttribute(v0);
                var ptr2 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                var len2 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len2, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr2, true);
            },
            __wbg_getBoundingClientRect_329ca748ec918b0c: function(arg0) {
                const ret = arg0.getBoundingClientRect();
                return ret;
            },
            __wbg_getCoalescedEvents_1a5b79e404343ee4: function(arg0) {
                const ret = arg0.getCoalescedEvents();
                return ret;
            },
            __wbg_getCoalescedEvents_3744f7436b47befb: function(arg0) {
                const ret = arg0.getCoalescedEvents;
                return ret;
            },
            __wbg_getComputedStyle_3be93eadae0000a9: function() { return handleError(function (arg0, arg1) {
                const ret = arg0.getComputedStyle(arg1);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            }, arguments); },
            __wbg_getContext_1938edb9a972f63d: function() { return handleError(function (arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.getContext(v0);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            }, arguments); },
            __wbg_getContext_9d32151c28a36ed6: function() { return handleError(function (arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.getContext(v0, arg3);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            }, arguments); },
            __wbg_getContext_d93f904b714852ae: function() { return handleError(function (arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.getContext(v0);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            }, arguments); },
            __wbg_getData_a7ee5645c60062ce: function() { return handleError(function (arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg2, arg3);
                const ret = arg1.getData(v0);
                const ptr2 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len2 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len2, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr2, true);
            }, arguments); },
            __wbg_getElementById_7ee213db584f37b0: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.getElementById(v0);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_getError_8687e93ec4a1d62e: function(arg0) {
                const ret = arg0.getError();
                return ret;
            },
            __wbg_getError_bb38cafe57b0913f: function(arg0) {
                const ret = arg0.getError();
                return ret;
            },
            __wbg_getExtension_30c10f49f67eb05d: function() { return handleError(function (arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.getExtension(v0);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            }, arguments); },
            __wbg_getModifierState_9f3a717fe260c2fd: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.getModifierState(v0);
                return ret;
            },
            __wbg_getOwnPropertyDescriptor_91249f9236d5b666: function(arg0, arg1) {
                const ret = Object.getOwnPropertyDescriptor(arg0, arg1);
                return ret;
            },
            __wbg_getParameter_4c67158a3cef7a34: function() { return handleError(function (arg0, arg1) {
                const ret = arg0.getParameter(arg1 >>> 0);
                return ret;
            }, arguments); },
            __wbg_getParameter_7fbe79a0114e119f: function() { return handleError(function (arg0, arg1) {
                const ret = arg0.getParameter(arg1 >>> 0);
                return ret;
            }, arguments); },
            __wbg_getProgramInfoLog_01799fd7b07b7f3c: function(arg0, arg1, arg2) {
                const ret = arg1.getProgramInfoLog(arg2);
                var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                var len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_getProgramInfoLog_92d61551e1ab39ea: function(arg0, arg1, arg2) {
                const ret = arg1.getProgramInfoLog(arg2);
                var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                var len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_getProgramParameter_1e7562e7d66170c3: function(arg0, arg1, arg2) {
                const ret = arg0.getProgramParameter(arg1, arg2 >>> 0);
                return ret;
            },
            __wbg_getProgramParameter_3edd526f9e5f6c10: function(arg0, arg1, arg2) {
                const ret = arg0.getProgramParameter(arg1, arg2 >>> 0);
                return ret;
            },
            __wbg_getPropertyValue_c0aae8b8341401f1: function() { return handleError(function (arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg2, arg3);
                const ret = arg1.getPropertyValue(v0);
                const ptr2 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len2 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len2, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr2, true);
            }, arguments); },
            __wbg_getRandomValues_8a1e37bd15953934: function() { return handleError(function (arg0) {
                globalThis.crypto.getRandomValues(arg0);
            }, arguments); },
            __wbg_getRandomValues_db3aaeb8394c1d98: function() { return handleError(function (arg0) {
                globalThis.crypto.getRandomValues(arg0);
            }, arguments); },
            __wbg_getShaderInfoLog_3cfe5b3e097d0f2d: function(arg0, arg1, arg2) {
                const ret = arg1.getShaderInfoLog(arg2);
                var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                var len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_getShaderInfoLog_8758e8aea7960121: function(arg0, arg1, arg2) {
                const ret = arg1.getShaderInfoLog(arg2);
                var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                var len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_getShaderParameter_a346f74d5ba41c4b: function(arg0, arg1, arg2) {
                const ret = arg0.getShaderParameter(arg1, arg2 >>> 0);
                return ret;
            },
            __wbg_getShaderParameter_fc64069fbc010d19: function(arg0, arg1, arg2) {
                const ret = arg0.getShaderParameter(arg1, arg2 >>> 0);
                return ret;
            },
            __wbg_getSupportedExtensions_f48b337512e8f8ce: function(arg0) {
                const ret = arg0.getSupportedExtensions();
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_getTexParameter_030fab9577f85004: function(arg0, arg1, arg2) {
                const ret = arg0.getTexParameter(arg1 >>> 0, arg2 >>> 0);
                return ret;
            },
            __wbg_getTexParameter_f21ab5c328768679: function(arg0, arg1, arg2) {
                const ret = arg0.getTexParameter(arg1 >>> 0, arg2 >>> 0);
                return ret;
            },
            __wbg_getTime_edc91481cbc4cd78: function(arg0) {
                const ret = arg0.getTime();
                return ret;
            },
            __wbg_getUniformLocation_6352e0669c8f5393: function(arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg2, arg3);
                const ret = arg0.getUniformLocation(arg1, v0);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_getUniformLocation_e0d11c86376cdd26: function(arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg2, arg3);
                const ret = arg0.getUniformLocation(arg1, v0);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_get_2080c49015e35254: function() { return handleError(function (arg0, arg1) {
                const ret = Reflect.get(arg0, arg1);
                return ret;
            }, arguments); },
            __wbg_get_8359b717672252c2: function() { return handleError(function (arg0, arg1) {
                const ret = arg0.get(arg1 >>> 0);
                return ret;
            }, arguments); },
            __wbg_get_d7176cfb76d71114: function(arg0, arg1) {
                const ret = arg0[arg1 >>> 0];
                return ret;
            },
            __wbg_get_dda7af58f405baa3: function(arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg2, arg3);
                const ret = arg1[v0];
                var ptr2 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                var len2 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len2, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr2, true);
            },
            __wbg_get_index_ff57aa2f75d9456b: function(arg0, arg1) {
                const ret = arg0[arg1 >>> 0];
                return ret;
            },
            __wbg_get_unchecked_e6325ad374eff861: function(arg0, arg1) {
                const ret = arg0[arg1 >>> 0];
                return ret;
            },
            __wbg_grow_3942f0079a68778d: function() { return handleError(function (arg0, arg1) {
                const ret = arg0.grow(arg1 >>> 0);
                return ret;
            }, arguments); },
            __wbg_height_1934e7a5ea0b477e: function(arg0) {
                const ret = arg0.height;
                return ret;
            },
            __wbg_height_4e985809fcad22ec: function(arg0) {
                const ret = arg0.height;
                return ret;
            },
            __wbg_height_ac6f1c3f49c13fe2: function(arg0) {
                const ret = arg0.height;
                return ret;
            },
            __wbg_id_2aec05cae0b5abeb: function(arg0, arg1) {
                const ret = arg1.id;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_inkwellsClipboard_f42b6e6ad7eb39b2: function() {
                inkwellsClipboard();
            },
            __wbg_inkwellsCopy_78818a002f2b8702: function(arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                inkwellsCopy(v0);
            },
            __wbg_inkwellsDark_15397f2283e686a2: function() {
                const ret = inkwellsDark();
                return ret;
            },
            __wbg_inkwellsHandOver_56e4bc516112f698: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                inkwellsHandOver(v0, arg2);
            },
            __wbg_inkwellsHeap_e6b075feb799a904: function() {
                const ret = inkwellsHeap();
                return ret;
            },
            __wbg_inkwellsLanguage_6289588c1e5c7c18: function(arg0) {
                const ret = inkwellsLanguage();
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_inkwellsLeave_ac8209ef4d4f8d0a: function(arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                inkwellsLeave(v0);
            },
            __wbg_inkwellsMoreWorkers_365854e945c78457: function(arg0) {
                inkwellsMoreWorkers(arg0 >>> 0);
            },
            __wbg_inkwellsOffset_f1f4e57753503846: function(arg0) {
                const ret = inkwellsOffset(arg0);
                return ret;
            },
            __wbg_inkwellsOnline_586fa9e4abe79ab7: function() {
                const ret = inkwellsOnline();
                return ret;
            },
            __wbg_inkwellsOpen_e44de128d358ebb3: function(arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                const ret = inkwellsOpen(v0);
                return ret;
            },
            __wbg_inkwellsPasted_7274eb805a603727: function(arg0) {
                const ret = inkwellsPasted();
                var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                var len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_inkwellsPick_69491fb1339959ab: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                inkwellsPick(v0, arg2 !== 0);
            },
            __wbg_inkwellsPointer_99bef64a75598d36: function(arg0) {
                const ret = inkwellsPointer(arg0);
                return ret;
            },
            __wbg_inkwellsRenew_03083f5d70cac303: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                inkwellsRenew(arg0, v0);
            },
            __wbg_inkwellsStream_8b5bfaa4d8f4768e: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                inkwellsStream(arg0 >>> 0, v0);
            },
            __wbg_inkwellsTouch_8604be9c46604b45: function() {
                const ret = inkwellsTouch();
                return ret;
            },
            __wbg_inlineSize_0be24bd91656e021: function(arg0) {
                const ret = arg0.inlineSize;
                return ret;
            },
            __wbg_inputType_871ec3c14b5b9f6a: function(arg0, arg1) {
                const ret = arg1.inputType;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_instanceof_CanvasRenderingContext2d_72a60be8aaadecab: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof CanvasRenderingContext2D;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_instanceof_HtmlCanvasElement_89f280683e987b9e: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof HTMLCanvasElement;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_instanceof_HtmlElement_ea32ea7121e0a496: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof HTMLElement;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_instanceof_HtmlInputElement_28751c98d77a5a65: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof HTMLInputElement;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_instanceof_Node_01bbf5179851b46b: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof Node;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_instanceof_OffscreenCanvasRenderingContext2d_a3c87a6b00a4bf2f: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof OffscreenCanvasRenderingContext2D;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_instanceof_Table_ee225635f35a8836: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof WebAssembly.Table;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_instanceof_WebGl2RenderingContext_de6feb460369d6c6: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof WebGL2RenderingContext;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_instanceof_Window_5cf453f5639aa1a2: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof Window;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_instanceof_WorkerGlobalScope_a8f1cd8c19b6daec: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof WorkerGlobalScope;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_isArray_bcf1376d0d732d08: function(arg0) {
                const ret = Array.isArray(arg0);
                return ret;
            },
            __wbg_isComposing_4b9450ae90c4e806: function(arg0) {
                const ret = arg0.isComposing;
                return ret;
            },
            __wbg_isComposing_b1e74068b6ff27e2: function(arg0) {
                const ret = arg0.isComposing;
                return ret;
            },
            __wbg_isIntersecting_ec9e594039aba037: function(arg0) {
                const ret = arg0.isIntersecting;
                return ret;
            },
            __wbg_isSameNode_1eda96b84821596e: function(arg0, arg1) {
                const ret = arg0.isSameNode(arg1);
                return ret;
            },
            __wbg_is_2248ff2b575d60c7: function(arg0, arg1) {
                const ret = Object.is(arg0, arg1);
                return ret;
            },
            __wbg_key_76125a528069feff: function(arg0, arg1) {
                const ret = arg1.key;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_languages_0b32c4aa72d6f0a7: function(arg0) {
                const ret = arg0.languages;
                return ret;
            },
            __wbg_languages_6102814e2a4f5511: function(arg0) {
                const ret = arg0.languages;
                return ret;
            },
            __wbg_length_186163212ffe79c3: function(arg0) {
                const ret = arg0.length;
                return ret;
            },
            __wbg_length_82a0ab9f89916136: function(arg0) {
                const ret = arg0.length;
                return ret;
            },
            __wbg_length_aa9b3d4585e24045: function(arg0) {
                const ret = arg0.length;
                return ret;
            },
            __wbg_length_b03a0fabb109b1e9: function(arg0) {
                const ret = arg0.length;
                return ret;
            },
            __wbg_linkProgram_99848b73f1ebab5f: function(arg0, arg1) {
                arg0.linkProgram(arg1);
            },
            __wbg_linkProgram_dee7cda98bacb12f: function(arg0, arg1) {
                arg0.linkProgram(arg1);
            },
            __wbg_location_1c5fe5c54f34cfc2: function(arg0) {
                const ret = arg0.location;
                return ret;
            },
            __wbg_log_7bec9c2cc451969e: function(arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                console.log(v0);
            },
            __wbg_loseContext_a18acbfd702dc716: function(arg0) {
                arg0.loseContext();
            },
            __wbg_matchMedia_b53687d22ec43649: function() { return handleError(function (arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.matchMedia(v0);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            }, arguments); },
            __wbg_matches_a47c420646498c64: function(arg0) {
                const ret = arg0.matches;
                return ret;
            },
            __wbg_matches_f3a9298a593d4ea9: function() { return handleError(function (arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.matches(v0);
                return ret;
            }, arguments); },
            __wbg_media_a175d27456ed4b5f: function(arg0, arg1) {
                const ret = arg1.media;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_message_43d8c8f1d543a349: function(arg0) {
                const ret = arg0.message;
                return ret;
            },
            __wbg_message_fc58bc095885b5e5: function(arg0, arg1) {
                const ret = arg1.message;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_metaKey_33c588e07fd74724: function(arg0) {
                const ret = arg0.metaKey;
                return ret;
            },
            __wbg_metaKey_34b378e7ba352fd6: function(arg0) {
                const ret = arg0.metaKey;
                return ret;
            },
            __wbg_movementX_afc28e8e2f7045f9: function(arg0) {
                const ret = arg0.movementX;
                return ret;
            },
            __wbg_movementY_1edbf6740a40c7d6: function(arg0) {
                const ret = arg0.movementY;
                return ret;
            },
            __wbg_naturalHeight_fb7d27a9642e796c: function(arg0) {
                const ret = arg0.naturalHeight;
                return ret;
            },
            __wbg_naturalWidth_c3b5a9ac32cd185e: function(arg0) {
                const ret = arg0.naturalWidth;
                return ret;
            },
            __wbg_navigator_9641ab32fa612dd1: function(arg0) {
                const ret = arg0.navigator;
                return ret;
            },
            __wbg_navigator_c17f443a6fe5d38d: function(arg0) {
                const ret = arg0.navigator;
                return ret;
            },
            __wbg_new_0_36d738a0c8cfac43: function() {
                const ret = new Date();
                return ret;
            },
            __wbg_new_12322218c2752b6c: function() { return handleError(function (arg0, arg1) {
                const ret = new ImageData(arg0, arg1 >>> 0);
                return ret;
            }, arguments); },
            __wbg_new_13de428334042d26: function(arg0) {
                const ret = new Uint8Array(arg0);
                return ret;
            },
            __wbg_new_37eb45aaf5eeb820: function() {
                const ret = new Array();
                return ret;
            },
            __wbg_new_433d3f85043258e7: function() { return handleError(function () {
                const ret = new XMLHttpRequest();
                return ret;
            }, arguments); },
            __wbg_new_4f75c2b453083268: function() { return handleError(function () {
                const ret = new MessageChannel();
                return ret;
            }, arguments); },
            __wbg_new_58d77b131b71b46c: function() { return handleError(function (arg0, arg1) {
                const ret = new ImageData(arg0, arg1 >>> 0);
                return ret;
            }, arguments); },
            __wbg_new_5f28518387ad0e34: function() { return handleError(function () {
                const ret = new AbortController();
                return ret;
            }, arguments); },
            __wbg_new_68957d2a912dfa0a: function(arg0) {
                const ret = new Int32Array(arg0);
                return ret;
            },
            __wbg_new_6b8a0b92b4e85f6d: function() { return handleError(function () {
                const ret = new DOMParser();
                return ret;
            }, arguments); },
            __wbg_new_b9daede95aa58c54: function() { return handleError(function (arg0) {
                const ret = new IntersectionObserver(arg0);
                return ret;
            }, arguments); },
            __wbg_new_ba40181b3f24ac80: function(arg0, arg1) {
                try {
                    var state0 = {a: arg0, b: arg1};
                    var cb0 = (arg0, arg1) => {
                        const a = state0.a;
                        state0.a = 0;
                        try {
                            return wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___js_sys_ac4eb016dd457926___Function_fn_wasm_bindgen_ded3c351585bc36f___JsValue_____wasm_bindgen_ded3c351585bc36f___sys__Undefined___js_sys_ac4eb016dd457926___Function_fn_wasm_bindgen_ded3c351585bc36f___JsValue_____wasm_bindgen_ded3c351585bc36f___sys__Undefined_______true_(a, state0.b, arg0, arg1);
                        } finally {
                            state0.a = a;
                        }
                    };
                    const ret = new Promise(cb0);
                    return ret;
                } finally {
                    state0.a = 0;
                }
            },
            __wbg_new_bb74001155cb8ca8: function() {
                const ret = new Error();
                return ret;
            },
            __wbg_new_bdf613c6b0b3d702: function() { return handleError(function (arg0) {
                const ret = new ResizeObserver(arg0);
                return ret;
            }, arguments); },
            __wbg_new_cd4348290afae586: function() {
                const ret = new Object();
                return ret;
            },
            __wbg_new_ce70c4505be3bdee: function(arg0) {
                const ret = new Uint8ClampedArray(arg0);
                return ret;
            },
            __wbg_new_d2b929834da740d3: function() { return handleError(function () {
                const ret = new Image();
                return ret;
            }, arguments); },
            __wbg_new_df63236ec481fcd7: function() { return handleError(function (arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                const ret = new Worker(v0);
                return ret;
            }, arguments); },
            __wbg_new_from_slice_b8daf545a41c6aa0: function(arg0, arg1) {
                const ret = new Uint8Array(getArrayU8FromWasm0(arg0, arg1));
                return ret;
            },
            __wbg_new_with_label_514f7c1b7d92f27a: function() { return handleError(function (arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                const ret = new TextDecoder(v0);
                return ret;
            }, arguments); },
            __wbg_new_with_length_01b143a7e5dd5a3e: function(arg0) {
                const ret = new Uint8Array(arg0 >>> 0);
                return ret;
            },
            __wbg_new_with_length_a3dc62dea6e2e158: function(arg0) {
                const ret = new Array(arg0 >>> 0);
                return ret;
            },
            __wbg_new_with_str_sequence_and_options_ea4ce88081790553: function() { return handleError(function (arg0, arg1) {
                const ret = new Blob(arg0, arg1);
                return ret;
            }, arguments); },
            __wbg_new_with_u8_array_sequence_and_options_ca80bf9b8bbc67cf: function() { return handleError(function (arg0, arg1) {
                const ret = new Blob(arg0, arg1);
                return ret;
            }, arguments); },
            __wbg_new_worker_ab40b804322ae831: function(arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                const ret = new Worker(v0);
                return ret;
            },
            __wbg_next_af5ac6a08bb0a717: function() { return handleError(function (arg0) {
                const ret = arg0.next();
                return ret;
            }, arguments); },
            __wbg_now_14a5e1e5d9651c74: function() {
                const ret = Date.now();
                return ret;
            },
            __wbg_now_463ac581d2fc7ea3: function() {
                const ret = Date.now();
                return ret;
            },
            __wbg_now_e7c6795a7f81e10f: function(arg0) {
                const ret = arg0.now();
                return ret;
            },
            __wbg_now_fd85c6ebf4092ce8: function() {
                const ret = performance.now();
                return ret;
            },
            __wbg_observe_0bd2cd721b4e32da: function(arg0, arg1) {
                arg0.observe(arg1);
            },
            __wbg_observe_1c390aab39e98a11: function(arg0, arg1) {
                arg0.observe(arg1);
            },
            __wbg_observe_2ffc8a70dc1147d1: function(arg0, arg1, arg2) {
                arg0.observe(arg1, arg2);
            },
            __wbg_of_027eb15371aac932: function(arg0) {
                const ret = Array.of(arg0);
                return ret;
            },
            __wbg_of_41bbc931cc6fa107: function(arg0, arg1, arg2, arg3) {
                const ret = Array.of(arg0, arg1, arg2, arg3);
                return ret;
            },
            __wbg_of_4cc373bef1f715a4: function(arg0, arg1, arg2) {
                const ret = Array.of(arg0, arg1, arg2);
                return ret;
            },
            __wbg_of_c39e96925d701310: function(arg0, arg1, arg2, arg3, arg4) {
                const ret = Array.of(arg0, arg1, arg2, arg3, arg4);
                return ret;
            },
            __wbg_of_e7ea0fcd535c1444: function(arg0, arg1) {
                const ret = Array.of(arg0, arg1);
                return ret;
            },
            __wbg_offsetHeight_91ca9e2be23502e5: function(arg0) {
                const ret = arg0.offsetHeight;
                return ret;
            },
            __wbg_offsetLeft_92a24794573f070b: function(arg0) {
                const ret = arg0.offsetLeft;
                return ret;
            },
            __wbg_offsetTop_18b5450f7d71de7f: function(arg0) {
                const ret = arg0.offsetTop;
                return ret;
            },
            __wbg_offsetWidth_ec7d4ad6adc7e29d: function(arg0) {
                const ret = arg0.offsetWidth;
                return ret;
            },
            __wbg_offsetX_33cc94e6aa2a69cf: function(arg0) {
                const ret = arg0.offsetX;
                return ret;
            },
            __wbg_offsetY_0d764c86f554a605: function(arg0) {
                const ret = arg0.offsetY;
                return ret;
            },
            __wbg_open_2053ae7791d71fe8: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                var v1 = getCachedStringFromWasm0(arg3, arg4);
                arg0.open(v0, v1, arg5 !== 0);
            }, arguments); },
            __wbg_open_25109992994e4492: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                var v1 = getCachedStringFromWasm0(arg3, arg4);
                const ret = arg0.open(v0, v1);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            }, arguments); },
            __wbg_parseFromString_d9dabe5c55062aa1: function() { return handleError(function (arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.parseFromString(v0, __wbindgen_enum_SupportedType[arg3]);
                return ret;
            }, arguments); },
            __wbg_performance_7e4e4494fdc9d07a: function(arg0) {
                const ret = arg0.performance;
                return ret;
            },
            __wbg_persisted_2a67f0a292f7f102: function(arg0) {
                const ret = arg0.persisted;
                return ret;
            },
            __wbg_pixelStorei_43dc7945a0d4d49c: function(arg0, arg1, arg2) {
                arg0.pixelStorei(arg1 >>> 0, arg2);
            },
            __wbg_pixelStorei_6dd56b4da047c480: function(arg0, arg1, arg2) {
                arg0.pixelStorei(arg1 >>> 0, arg2);
            },
            __wbg_platform_52fc79c201f26d9a: function() { return handleError(function (arg0, arg1) {
                const ret = arg1.platform;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            }, arguments); },
            __wbg_play_3997a1be51d27925: function(arg0) {
                arg0.play();
            },
            __wbg_pointerId_79742963a7afa662: function(arg0) {
                const ret = arg0.pointerId;
                return ret;
            },
            __wbg_pointerType_c9fa8bdb617406a5: function(arg0, arg1) {
                const ret = arg1.pointerType;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_port1_3496d05bb44c8f4e: function(arg0) {
                const ret = arg0.port1;
                return ret;
            },
            __wbg_port2_7bdd24b86c6fc95d: function(arg0) {
                const ret = arg0.port2;
                return ret;
            },
            __wbg_postMessage_56704f0f0cc1999c: function() { return handleError(function (arg0, arg1) {
                arg0.postMessage(arg1);
            }, arguments); },
            __wbg_postMessage_a8a190b3536a4954: function() { return handleError(function (arg0, arg1) {
                arg0.postMessage(arg1);
            }, arguments); },
            __wbg_postMessage_bd2251942b5b5242: function() { return handleError(function (arg0, arg1, arg2) {
                arg0.postMessage(arg1, arg2);
            }, arguments); },
            __wbg_postTask_e2439afddcdfbb55: function(arg0, arg1, arg2) {
                const ret = arg0.postTask(arg1, arg2);
                return ret;
            },
            __wbg_pressure_7f8a77640ff8cf66: function(arg0) {
                const ret = arg0.pressure;
                return ret;
            },
            __wbg_preventDefault_cfb06b02e7406899: function(arg0) {
                arg0.preventDefault();
            },
            __wbg_prototype_8e722a92fa7fa7ae: function() {
                const ret = ResizeObserverEntry.prototype;
                return ret;
            },
            __wbg_prototypesetcall_13162965d1fe7aa3: function(arg0, arg1, arg2) {
                Uint8Array.prototype.set.call(getArrayU8FromWasm0(arg0, arg1), arg2);
            },
            __wbg_push_c9f4893fc209f768: function(arg0, arg1) {
                const ret = arg0.push(arg1);
                return ret;
            },
            __wbg_putImageData_11076f9f425c3c3e: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
                arg0.putImageData(arg1, arg2, arg3, arg4, arg5, arg6, arg7);
            }, arguments); },
            __wbg_putImageData_b49be7f87378ca74: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
                arg0.putImageData(arg1, arg2, arg3, arg4, arg5, arg6, arg7);
            }, arguments); },
            __wbg_querySelector_72201b7c62dc196b: function() { return handleError(function (arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                const ret = arg0.querySelector(v0);
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            }, arguments); },
            __wbg_queueMicrotask_1e8503a8a690f0a3: function(arg0) {
                const ret = arg0.queueMicrotask;
                return ret;
            },
            __wbg_queueMicrotask_4a1a4d8dd332373b: function(arg0) {
                queueMicrotask(arg0);
            },
            __wbg_queueMicrotask_dafde2da3ffcbaa1: function(arg0, arg1) {
                arg0.queueMicrotask(arg1);
            },
            __wbg_random_df36b90cd78a7d54: function() {
                const ret = Math.random();
                return ret;
            },
            __wbg_readPixels_22316d250d820aff: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
                arg0.readPixels(arg1, arg2, arg3, arg4, arg5 >>> 0, arg6 >>> 0, arg7);
            }, arguments); },
            __wbg_readPixels_56a96c4d106afcbc: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
                arg0.readPixels(arg1, arg2, arg3, arg4, arg5 >>> 0, arg6 >>> 0, arg7);
            }, arguments); },
            __wbg_readPixels_7c7b54a733248182: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
                arg0.readPixels(arg1, arg2, arg3, arg4, arg5 >>> 0, arg6 >>> 0, arg7);
            }, arguments); },
            __wbg_relatedTarget_ad92f7baccf4721a: function(arg0) {
                const ret = arg0.relatedTarget;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_removeEventListener_4e20bd5fac3de092: function() { return handleError(function (arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                arg0.removeEventListener(v0, arg3);
            }, arguments); },
            __wbg_removeListener_5bad3b754268452a: function() { return handleError(function (arg0, arg1) {
                arg0.removeListener(arg1);
            }, arguments); },
            __wbg_removeProperty_24e2a492b137f2d7: function() { return handleError(function (arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg2, arg3);
                const ret = arg1.removeProperty(v0);
                const ptr2 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len2 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len2, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr2, true);
            }, arguments); },
            __wbg_remove_8228e91d7ddbc755: function(arg0) {
                arg0.remove();
            },
            __wbg_renderbufferStorage_0d080ee86520d3bd: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.renderbufferStorage(arg1 >>> 0, arg2 >>> 0, arg3, arg4);
            },
            __wbg_renderbufferStorage_ebe429f577dae949: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.renderbufferStorage(arg1 >>> 0, arg2 >>> 0, arg3, arg4);
            },
            __wbg_repeat_f86675ce521ba584: function(arg0) {
                const ret = arg0.repeat;
                return ret;
            },
            __wbg_requestAnimationFrame_9ba49d36a19ca83c: function() { return handleError(function (arg0, arg1) {
                const ret = arg0.requestAnimationFrame(arg1);
                return ret;
            }, arguments); },
            __wbg_requestFullscreen_3f16e43f398ce624: function(arg0) {
                const ret = arg0.requestFullscreen();
                return ret;
            },
            __wbg_requestFullscreen_93781fd09368f2da: function(arg0) {
                const ret = arg0.requestFullscreen;
                return ret;
            },
            __wbg_requestIdleCallback_9a533647a3cd774f: function(arg0) {
                const ret = arg0.requestIdleCallback;
                return ret;
            },
            __wbg_requestIdleCallback_accca4fa3cbdc651: function() { return handleError(function (arg0, arg1) {
                const ret = arg0.requestIdleCallback(arg1);
                return ret;
            }, arguments); },
            __wbg_resolve_dbf78ab4942478b0: function(arg0) {
                const ret = Promise.resolve(arg0);
                return ret;
            },
            __wbg_responseType_573d7f3573a3bf92: function(arg0) {
                const ret = arg0.responseType;
                return (__wbindgen_enum_XmlHttpRequestResponseType.indexOf(ret) + 1 || 7) - 1;
            },
            __wbg_response_909ec67532c29a2f: function() { return handleError(function (arg0) {
                const ret = arg0.response;
                return ret;
            }, arguments); },
            __wbg_revokeObjectURL_52940372bc4245cf: function() { return handleError(function (arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                URL.revokeObjectURL(v0);
            }, arguments); },
            __wbg_scheduler_dfe8fec13ee211e7: function(arg0) {
                const ret = arg0.scheduler;
                return ret;
            },
            __wbg_scheduler_ff2cc7a0c49a1152: function(arg0) {
                const ret = arg0.scheduler;
                return ret;
            },
            __wbg_scissor_17956d9d23dfe025: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.scissor(arg1, arg2, arg3, arg4);
            },
            __wbg_scissor_bb7201f050f220ac: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.scissor(arg1, arg2, arg3, arg4);
            },
            __wbg_self_9c0fff13ad23b4cb: function() { return handleError(function () {
                const ret = self.self;
                return ret;
            }, arguments); },
            __wbg_send_969238156a10e075: function() { return handleError(function (arg0, arg1) {
                arg0.send(arg1);
            }, arguments); },
            __wbg_send_a5f53efbb0af4f46: function() { return handleError(function (arg0) {
                arg0.send();
            }, arguments); },
            __wbg_setAttribute_f75317b2b5cabfb4: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                var v1 = getCachedStringFromWasm0(arg3, arg4);
                arg0.setAttribute(v0, v1);
            }, arguments); },
            __wbg_setData_ee4b069576146f33: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                var v1 = getCachedStringFromWasm0(arg3, arg4);
                arg0.setData(v0, v1);
            }, arguments); },
            __wbg_setPointerCapture_49f83ce093912db8: function() { return handleError(function (arg0, arg1) {
                arg0.setPointerCapture(arg1);
            }, arguments); },
            __wbg_setProperty_3fe74e09d53acb0b: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                var v1 = getCachedStringFromWasm0(arg3, arg4);
                arg0.setProperty(v0, v1);
            }, arguments); },
            __wbg_setRequestHeader_a62c26acc62b07c7: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                var v1 = getCachedStringFromWasm0(arg3, arg4);
                arg0.setRequestHeader(v0, v1);
            }, arguments); },
            __wbg_setTimeout_01207b745d9585ca: function() { return handleError(function (arg0, arg1) {
                const ret = arg0.setTimeout(arg1);
                return ret;
            }, arguments); },
            __wbg_setTimeout_9ef22b48643bd7de: function() { return handleError(function (arg0, arg1, arg2) {
                const ret = arg0.setTimeout(arg1, arg2);
                return ret;
            }, arguments); },
            __wbg_set_118fefd528ab0a79: function(arg0, arg1, arg2) {
                arg0.set(arg1, arg2 >>> 0);
            },
            __wbg_set_2793479888329cb6: function() { return handleError(function (arg0, arg1, arg2) {
                const ret = Reflect.set(arg0, arg1, arg2);
                return ret;
            }, arguments); },
            __wbg_set_715c825fc01d0c67: function() { return handleError(function (arg0, arg1, arg2) {
                arg0.set(arg1 >>> 0, arg2);
            }, arguments); },
            __wbg_set_antialias_071fb3595a9eb19c: function(arg0, arg1) {
                arg0.antialias = arg1 !== 0;
            },
            __wbg_set_box_fc386a28d2eedbf8: function(arg0, arg1) {
                arg0.box = __wbindgen_enum_ResizeObserverBoxOptions[arg1];
            },
            __wbg_set_crossOrigin_eaf70f07e764020a: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                arg0.crossOrigin = v0;
            },
            __wbg_set_cursor_53a8f8433d6b1be4: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                arg0.cursor = v0;
            },
            __wbg_set_d2d33b52458e984a: function(arg0, arg1, arg2) {
                arg0[arg1 >>> 0] = arg2;
            },
            __wbg_set_duration_78851cce0ee6c405: function(arg0, arg1) {
                arg0.duration = arg1;
            },
            __wbg_set_feb3714f475485ba: function(arg0, arg1, arg2) {
                arg0.set(getArrayU8FromWasm0(arg1, arg2));
            },
            __wbg_set_fillStyle_95fde67582a9c695: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                arg0.fillStyle = v0;
            },
            __wbg_set_font_aa0c0c514c73a5fa: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                arg0.font = v0;
            },
            __wbg_set_height_82758a6572da0b2d: function(arg0, arg1) {
                arg0.height = arg1 >>> 0;
            },
            __wbg_set_height_ae0610d318c3428c: function(arg0, arg1) {
                arg0.height = arg1 >>> 0;
            },
            __wbg_set_height_ae24c2f7d580ae0a: function(arg0, arg1) {
                arg0.height = arg1 >>> 0;
            },
            __wbg_set_iterations_47ebfb1ff2228ad5: function(arg0, arg1) {
                arg0.iterations = arg1;
            },
            __wbg_set_onload_5ddf9ad234b8c847: function(arg0, arg1) {
                arg0.onload = arg1;
            },
            __wbg_set_onmessage_2c118f9979657ab3: function(arg0, arg1) {
                arg0.onmessage = arg1;
            },
            __wbg_set_onmessage_5e09c5c5df17fb8b: function(arg0, arg1) {
                arg0.onmessage = arg1;
            },
            __wbg_set_premultiply_alpha_68cb8384fca275d4: function(arg0, arg1) {
                arg0.premultiplyAlpha = __wbindgen_enum_PremultiplyAlpha[arg1];
            },
            __wbg_set_responseType_e08a4356df5bc72d: function(arg0, arg1) {
                arg0.responseType = __wbindgen_enum_XmlHttpRequestResponseType[arg1];
            },
            __wbg_set_src_da602cd25f3603f8: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                arg0.src = v0;
            },
            __wbg_set_stencil_ec417ea3f251bd23: function(arg0, arg1) {
                arg0.stencil = arg1 !== 0;
            },
            __wbg_set_timeout_c4cdcfdcfa7461e9: function(arg0, arg1) {
                arg0.timeout = arg1 >>> 0;
            },
            __wbg_set_type_609b0cea6429d7bb: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                arg0.type = v0;
            },
            __wbg_set_value_cb7e77c93a95e491: function(arg0, arg1, arg2) {
                var v0 = getCachedStringFromWasm0(arg1, arg2);
                arg0.value = v0;
            },
            __wbg_set_width_5f89a551b5472887: function(arg0, arg1) {
                arg0.width = arg1 >>> 0;
            },
            __wbg_set_width_caea3a6c19ea162f: function(arg0, arg1) {
                arg0.width = arg1 >>> 0;
            },
            __wbg_set_width_eb3001e1dcabb909: function(arg0, arg1) {
                arg0.width = arg1 >>> 0;
            },
            __wbg_shaderSource_519d0f56b613b2f9: function(arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg2, arg3);
                arg0.shaderSource(arg1, v0);
            },
            __wbg_shaderSource_c4c06a3cbc2e7bf3: function(arg0, arg1, arg2, arg3) {
                var v0 = getCachedStringFromWasm0(arg2, arg3);
                arg0.shaderSource(arg1, v0);
            },
            __wbg_shiftKey_6a84be2563ae8a55: function(arg0) {
                const ret = arg0.shiftKey;
                return ret;
            },
            __wbg_shiftKey_a6ce93ef743d5834: function(arg0) {
                const ret = arg0.shiftKey;
                return ret;
            },
            __wbg_signal_fac908876f45725d: function(arg0) {
                const ret = arg0.signal;
                return ret;
            },
            __wbg_slice_755033ec72548d4a: function(arg0, arg1, arg2) {
                const ret = arg0.slice(arg1 >>> 0, arg2 >>> 0);
                return ret;
            },
            __wbg_src_7a0be3a7bf7bbf4b: function(arg0, arg1) {
                const ret = arg1.src;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_stack_575c4e0918581b9c: function(arg0, arg1) {
                const ret = arg1.stack;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_start_519d7e0585a678a1: function(arg0) {
                arg0.start();
            },
            __wbg_static_accessor_CORES_cb90fe4bbfd745e9: function(arg0) {
                const ret = typeof navigator === 'undefined' ? undefined : navigator?.hardwareConcurrency;
                getDataViewMemory0().setFloat64((arg0 >>> 0) + 8 * 1, isLikeNone(ret) ? 0 : ret, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, !isLikeNone(ret), true);
            },
            __wbg_static_accessor_GLOBAL_THIS_003ee833af9699fc: function() {
                const ret = typeof globalThis === 'undefined' ? undefined : globalThis;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_static_accessor_GLOBAL_e4293fb22cbe77da: function() {
                const ret = typeof global === 'undefined' ? undefined : global;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_static_accessor_ORIGIN_51d967e4ca63b45d: function() {
                const ret = performance.timeOrigin;
                return ret;
            },
            __wbg_static_accessor_SELF_53bb20457401453d: function() {
                const ret = typeof self === 'undefined' ? undefined : self;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_static_accessor_WINDOW_b5e0810bfecb7feb: function() {
                const ret = typeof window === 'undefined' ? undefined : window;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_status_5432a759e0b4975d: function() { return handleError(function (arg0) {
                const ret = arg0.status;
                return ret;
            }, arguments); },
            __wbg_stencilFunc_46daf5f131c1c9e1: function(arg0, arg1, arg2, arg3) {
                arg0.stencilFunc(arg1 >>> 0, arg2, arg3 >>> 0);
            },
            __wbg_stencilFunc_4eff2293c1db9e2b: function(arg0, arg1, arg2, arg3) {
                arg0.stencilFunc(arg1 >>> 0, arg2, arg3 >>> 0);
            },
            __wbg_stencilMask_1fe24adb96500c11: function(arg0, arg1) {
                arg0.stencilMask(arg1 >>> 0);
            },
            __wbg_stencilMask_6d5dbf91337de94e: function(arg0, arg1) {
                arg0.stencilMask(arg1 >>> 0);
            },
            __wbg_stencilOpSeparate_9a2068a0767d6507: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.stencilOpSeparate(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0, arg4 >>> 0);
            },
            __wbg_stencilOpSeparate_f4319497016868f8: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.stencilOpSeparate(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0, arg4 >>> 0);
            },
            __wbg_stencilOp_7b7cd344e58c9244: function(arg0, arg1, arg2, arg3) {
                arg0.stencilOp(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0);
            },
            __wbg_stencilOp_8303d59486f93ed5: function(arg0, arg1, arg2, arg3) {
                arg0.stencilOp(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0);
            },
            __wbg_style_f499e599ac70277f: function(arg0) {
                const ret = arg0.style;
                return ret;
            },
            __wbg_subarray_58f388a9247ac0bb: function(arg0, arg1, arg2) {
                const ret = arg0.subarray(arg1 >>> 0, arg2 >>> 0);
                return ret;
            },
            __wbg_tagName_775bb05619a5c52f: function(arg0, arg1) {
                const ret = arg1.tagName;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            __wbg_texImage2D_20b5002326193fe6: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
                arg0.texImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5, arg6, arg7 >>> 0, arg8 >>> 0, arg9);
            }, arguments); },
            __wbg_texImage2D_5048d2cd8540da16: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
                arg0.texImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5, arg6, arg7 >>> 0, arg8 >>> 0, arg9);
            }, arguments); },
            __wbg_texImage2D_84bdef619a1ea935: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
                arg0.texImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5, arg6, arg7 >>> 0, arg8 >>> 0, arg9);
            }, arguments); },
            __wbg_texParameteri_0afc5d515132fed2: function(arg0, arg1, arg2, arg3) {
                arg0.texParameteri(arg1 >>> 0, arg2 >>> 0, arg3);
            },
            __wbg_texParameteri_e24e4fdc17153838: function(arg0, arg1, arg2, arg3) {
                arg0.texParameteri(arg1 >>> 0, arg2 >>> 0, arg3);
            },
            __wbg_texSubImage2D_4343af4633b8b8f8: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
                arg0.texSubImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5, arg6, arg7 >>> 0, arg8 >>> 0, arg9);
            }, arguments); },
            __wbg_texSubImage2D_4aef07460a86c81e: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
                arg0.texSubImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5, arg6, arg7 >>> 0, arg8 >>> 0, arg9);
            }, arguments); },
            __wbg_texSubImage2D_61c1421cfb69a37e: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
                arg0.texSubImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5 >>> 0, arg6 >>> 0, arg7);
            }, arguments); },
            __wbg_texSubImage2D_62895aac0d6c3177: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
                arg0.texSubImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5 >>> 0, arg6 >>> 0, arg7);
            }, arguments); },
            __wbg_texSubImage2D_711516a8a98bec6a: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
                arg0.texSubImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5 >>> 0, arg6 >>> 0, arg7);
            }, arguments); },
            __wbg_texSubImage2D_a26a8700e734449a: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
                arg0.texSubImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5, arg6, arg7 >>> 0, arg8 >>> 0, arg9);
            }, arguments); },
            __wbg_texSubImage2D_fed0a884356d02d6: function() { return handleError(function (arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
                arg0.texSubImage2D(arg1 >>> 0, arg2, arg3, arg4, arg5 >>> 0, arg6 >>> 0, arg7);
            }, arguments); },
            __wbg_then_3a4f899454bcf8c9: function(arg0, arg1) {
                const ret = arg0.then(arg1);
                return ret;
            },
            __wbg_then_656f253a5dd7d8ea: function(arg0, arg1, arg2) {
                const ret = arg0.then(arg1, arg2);
                return ret;
            },
            __wbg_then_e3f7f2d365708be8: function(arg0, arg1) {
                const ret = arg0.then(arg1);
                return ret;
            },
            __wbg_timeOrigin_753cb14441f98ada: function(arg0) {
                const ret = arg0.timeOrigin;
                return ret;
            },
            __wbg_toBlob_b35589a16fcf898c: function() { return handleError(function (arg0, arg1) {
                arg0.toBlob(arg1);
            }, arguments); },
            __wbg_transferFromImageBitmap_25cb78fc1e9ae183: function(arg0, arg1) {
                arg0.transferFromImageBitmap(arg1);
            },
            __wbg_uniform1i_385ebc488d4d763f: function(arg0, arg1, arg2) {
                arg0.uniform1i(arg1, arg2);
            },
            __wbg_uniform1i_778a02a48ecdceed: function(arg0, arg1, arg2) {
                arg0.uniform1i(arg1, arg2);
            },
            __wbg_uniform2fv_486658e6bcddfbaf: function(arg0, arg1, arg2, arg3) {
                arg0.uniform2fv(arg1, getArrayF32FromWasm0(arg2, arg3));
            },
            __wbg_uniform2fv_71fe605c72879b61: function(arg0, arg1, arg2, arg3) {
                arg0.uniform2fv(arg1, getArrayF32FromWasm0(arg2, arg3));
            },
            __wbg_uniform4fv_a1415c11925ac651: function(arg0, arg1, arg2, arg3) {
                arg0.uniform4fv(arg1, getArrayF32FromWasm0(arg2, arg3));
            },
            __wbg_uniform4fv_d3afea28181f5342: function(arg0, arg1, arg2, arg3) {
                arg0.uniform4fv(arg1, getArrayF32FromWasm0(arg2, arg3));
            },
            __wbg_unobserve_fff2444f7a490382: function(arg0, arg1) {
                arg0.unobserve(arg1);
            },
            __wbg_useProgram_d9c24a7d8632c4c1: function(arg0, arg1) {
                arg0.useProgram(arg1);
            },
            __wbg_useProgram_f6341ea2eeea1e5a: function(arg0, arg1) {
                arg0.useProgram(arg1);
            },
            __wbg_userAgentData_0148e444c4b01dac: function(arg0) {
                const ret = arg0.userAgentData;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_userAgent_a20b4771d027eeaa: function() { return handleError(function (arg0, arg1) {
                const ret = arg1.userAgent;
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            }, arguments); },
            __wbg_value_bfe4d7d3c9cebaa6: function(arg0) {
                const ret = arg0.value;
                return ret;
            },
            __wbg_value_e0f328965e184931: function(arg0) {
                const ret = arg0.value;
                return ret;
            },
            __wbg_values_01b79ec198898dfb: function(arg0) {
                const ret = Object.values(arg0);
                return ret;
            },
            __wbg_values_f8eed8e0cb938370: function(arg0) {
                const ret = arg0.values();
                return ret;
            },
            __wbg_vertexAttribPointer_39b706eb26c50057: function(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
                arg0.vertexAttribPointer(arg1 >>> 0, arg2, arg3 >>> 0, arg4 !== 0, arg5, arg6);
            },
            __wbg_vertexAttribPointer_9e0e4517b8d274bd: function(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
                arg0.vertexAttribPointer(arg1 >>> 0, arg2, arg3 >>> 0, arg4 !== 0, arg5, arg6);
            },
            __wbg_viewport_aaac6dd8cff1831a: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.viewport(arg1, arg2, arg3, arg4);
            },
            __wbg_viewport_cdae9e8b2f33343d: function(arg0, arg1, arg2, arg3, arg4) {
                arg0.viewport(arg1, arg2, arg3, arg4);
            },
            __wbg_visibilityState_b1951b0d978d7cf3: function(arg0) {
                const ret = arg0.visibilityState;
                return (__wbindgen_enum_VisibilityState.indexOf(ret) + 1 || 3) - 1;
            },
            __wbg_waitAsync_44d21aa5306efd6b: function() {
                const ret = Atomics.waitAsync;
                return ret;
            },
            __wbg_waitAsync_8fcbe0cb448a7f98: function(arg0, arg1, arg2) {
                const ret = Atomics.waitAsync(arg0, arg1 >>> 0, arg2);
                return ret;
            },
            __wbg_webkitExitFullscreen_f487871f11a8185e: function(arg0) {
                arg0.webkitExitFullscreen();
            },
            __wbg_webkitFullscreenElement_764e8753a8a542d7: function(arg0) {
                const ret = arg0.webkitFullscreenElement;
                return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
            },
            __wbg_webkitRequestFullscreen_c4ec4df7be373ffd: function(arg0) {
                arg0.webkitRequestFullscreen();
            },
            __wbg_width_b81b030bc60498d5: function(arg0) {
                const ret = arg0.width;
                return ret;
            },
            __wbg_width_babc5dc7654771b1: function(arg0) {
                const ret = arg0.width;
                return ret;
            },
            __wbg_width_e84eb9f231f9e62a: function(arg0) {
                const ret = arg0.width;
                return ret;
            },
            __wbg_window_341aeb51e06c5daf: function() { return handleError(function () {
                const ret = window.window;
                return ret;
            }, arguments); },
            __wbg_x_54d5f149ad41e730: function(arg0) {
                const ret = arg0.x;
                return ret;
            },
            __wbg_y_c6112724c3d3edbf: function(arg0) {
                const ret = arg0.y;
                return ret;
            },
            __wbindgen_generic_0000000000000001: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref], shim_idx: 22910, ret: Result(Unit), inner_ret: Some(Result(Unit)) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue__core_d4df5c613a910566___result__Result_____wasm_bindgen_ded3c351585bc36f___JsError___true_);
                return ret;
            },
            __wbindgen_generic_0000000000000002: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref], shim_idx: 22912, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___js_sys_ac4eb016dd457926___futures__task__wait_async_polyfill__MessageEvent______true_);
                return ret;
            },
            __wbindgen_generic_0000000000000003: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Externref], shim_idx: 28685, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true_);
                return ret;
            },
            __wbindgen_generic_0000000000000004: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("Array<any>"), NamedExternref("ResizeObserver")], shim_idx: 28686, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___js_sys_ac4eb016dd457926___Array__web_sys_20f34f869c9b2365___features__gen_ResizeObserver__ResizeObserver______true_);
                return ret;
            },
            __wbindgen_generic_0000000000000005: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("Array<any>")], shim_idx: 28685, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__30);
                return ret;
            },
            __wbindgen_generic_0000000000000006: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("ClipboardEvent")], shim_idx: 852, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
                const ret = makeClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true_);
                return ret;
            },
            __wbindgen_generic_0000000000000007: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("CompositionEvent")], shim_idx: 852, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
                const ret = makeClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__32);
                return ret;
            },
            __wbindgen_generic_0000000000000008: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("Event")], shim_idx: 28685, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__33);
                return ret;
            },
            __wbindgen_generic_0000000000000009: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("FocusEvent")], shim_idx: 28685, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__34);
                return ret;
            },
            __wbindgen_generic_000000000000000a: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("FocusEvent")], shim_idx: 852, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
                const ret = makeClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__35);
                return ret;
            },
            __wbindgen_generic_000000000000000b: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("InputEvent")], shim_idx: 852, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
                const ret = makeClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__36);
                return ret;
            },
            __wbindgen_generic_000000000000000c: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("KeyboardEvent")], shim_idx: 28685, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__37);
                return ret;
            },
            __wbindgen_generic_000000000000000d: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("KeyboardEvent")], shim_idx: 852, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
                const ret = makeClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__38);
                return ret;
            },
            __wbindgen_generic_000000000000000e: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("PageTransitionEvent")], shim_idx: 28685, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__39);
                return ret;
            },
            __wbindgen_generic_000000000000000f: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("PointerEvent")], shim_idx: 28685, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__40);
                return ret;
            },
            __wbindgen_generic_0000000000000010: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("WebGLContextEvent")], shim_idx: 852, ret: Unit, inner_ret: Some(Unit) }, mutable: false }) -> Externref`.
                const ret = makeClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__41);
                return ret;
            },
            __wbindgen_generic_0000000000000011: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [NamedExternref("WheelEvent")], shim_idx: 28685, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__42);
                return ret;
            },
            __wbindgen_generic_0000000000000012: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [Option(NamedExternref("Blob"))], shim_idx: 28684, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___core_d4df5c613a910566___option__Option_web_sys_20f34f869c9b2365___features__gen_Blob__Blob_______true_);
                return ret;
            },
            __wbindgen_generic_0000000000000013: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [], shim_idx: 1117, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke_______true_);
                return ret;
            },
            __wbindgen_generic_0000000000000014: function(arg0, arg1) {
                // Cast intrinsic for `Closure(Closure { owned: true, function: Function { arguments: [], shim_idx: 28683, ret: Unit, inner_ret: Some(Unit) }, mutable: true }) -> Externref`.
                const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke_______true__1_);
                return ret;
            },
            __wbindgen_generic_0000000000000015: function(arg0) {
                // Cast intrinsic for `F64 -> Externref`.
                const ret = arg0;
                return ret;
            },
            __wbindgen_generic_0000000000000016: function(arg0, arg1) {
                var v0 = getCachedStringFromWasm0(arg0, arg1);
                // Cast intrinsic for `Ref(CachedString) -> Externref`.
                const ret = v0;
                return ret;
            },
            __wbindgen_generic_0000000000000017: function(arg0, arg1) {
                // Cast intrinsic for `Ref(Slice(F32)) -> NamedExternref("Float32Array")`.
                const ret = getArrayF32FromWasm0(arg0, arg1);
                return ret;
            },
            __wbindgen_generic_0000000000000018: function(arg0, arg1) {
                // Cast intrinsic for `Ref(Slice(I16)) -> NamedExternref("Int16Array")`.
                const ret = getArrayI16FromWasm0(arg0, arg1);
                return ret;
            },
            __wbindgen_generic_0000000000000019: function(arg0, arg1) {
                // Cast intrinsic for `Ref(Slice(I32)) -> NamedExternref("Int32Array")`.
                const ret = getArrayI32FromWasm0(arg0, arg1);
                return ret;
            },
            __wbindgen_generic_000000000000001a: function(arg0, arg1) {
                // Cast intrinsic for `Ref(Slice(I8)) -> NamedExternref("Int8Array")`.
                const ret = getArrayI8FromWasm0(arg0, arg1);
                return ret;
            },
            __wbindgen_generic_000000000000001b: function(arg0, arg1) {
                // Cast intrinsic for `Ref(Slice(U16)) -> NamedExternref("Uint16Array")`.
                const ret = getArrayU16FromWasm0(arg0, arg1);
                return ret;
            },
            __wbindgen_generic_000000000000001c: function(arg0, arg1) {
                // Cast intrinsic for `Ref(Slice(U32)) -> NamedExternref("Uint32Array")`.
                const ret = getArrayU32FromWasm0(arg0, arg1);
                return ret;
            },
            __wbindgen_generic_000000000000001d: function(arg0, arg1) {
                // Cast intrinsic for `Ref(Slice(U8)) -> NamedExternref("Uint8Array")`.
                const ret = getArrayU8FromWasm0(arg0, arg1);
                return ret;
            },
            __wbindgen_init_externref_table: function() {
                const table = wasm.__wbindgen_externrefs;
                table.set(0, undefined);
                table.set(1024, undefined);
                table.set(1025, null);
                table.set(1026, true);
                table.set(1027, false);
            },
            __wbindgen_link_bdfdbb5f216b9442: function(arg0) {
                const val = `onmessage = function (ev) {
                    let [ia, index, value] = ev.data;
                    ia = new Int32Array(ia.buffer);
                    let result = Atomics.wait(ia, index, value);
                    postMessage(result);
                };
                `;
                const ret = typeof URL.createObjectURL === 'undefined' ? "data:application/javascript," + encodeURIComponent(val) : URL.createObjectURL(new Blob([val], { type: "text/javascript" }));
                const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                const len1 = WASM_VECTOR_LEN;
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
                getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
            },
            memory: memory || new WebAssembly.Memory({initial:153,maximum:32768,shared:true}),
        };
        return {
            __proto__: null,
            "./inkwells_bg.js": import0,
        };
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke_______true_(arg0, arg1) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke_______true_(arg0, arg1);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke_______true__1_(arg0, arg1) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke_______true__1_(arg0, arg1);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___js_sys_ac4eb016dd457926___futures__task__wait_async_polyfill__MessageEvent______true_(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___js_sys_ac4eb016dd457926___futures__task__wait_async_polyfill__MessageEvent______true_(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true_(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true_(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__30(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__30(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true_(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true_(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__32(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__32(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__33(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__33(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__34(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__34(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__35(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__35(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__36(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__36(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__37(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__37(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__38(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__38(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__39(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__39(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__40(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__40(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__41(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___web_sys_20f34f869c9b2365___features__gen_FocusEvent__FocusEvent______true__41(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__42(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue______true__42(arg0, arg1, arg2);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue__core_d4df5c613a910566___result__Result_____wasm_bindgen_ded3c351585bc36f___JsError___true_(arg0, arg1, arg2) {
        const ret = wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___wasm_bindgen_ded3c351585bc36f___JsValue__core_d4df5c613a910566___result__Result_____wasm_bindgen_ded3c351585bc36f___JsError___true_(arg0, arg1, arg2);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___js_sys_ac4eb016dd457926___Function_fn_wasm_bindgen_ded3c351585bc36f___JsValue_____wasm_bindgen_ded3c351585bc36f___sys__Undefined___js_sys_ac4eb016dd457926___Function_fn_wasm_bindgen_ded3c351585bc36f___JsValue_____wasm_bindgen_ded3c351585bc36f___sys__Undefined_______true_(arg0, arg1, arg2, arg3) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___js_sys_ac4eb016dd457926___Function_fn_wasm_bindgen_ded3c351585bc36f___JsValue_____wasm_bindgen_ded3c351585bc36f___sys__Undefined___js_sys_ac4eb016dd457926___Function_fn_wasm_bindgen_ded3c351585bc36f___JsValue_____wasm_bindgen_ded3c351585bc36f___sys__Undefined_______true_(arg0, arg1, arg2, arg3);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___js_sys_ac4eb016dd457926___Array__web_sys_20f34f869c9b2365___features__gen_ResizeObserver__ResizeObserver______true_(arg0, arg1, arg2, arg3) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___js_sys_ac4eb016dd457926___Array__web_sys_20f34f869c9b2365___features__gen_ResizeObserver__ResizeObserver______true_(arg0, arg1, arg2, arg3);
    }

    function wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___core_d4df5c613a910566___option__Option_web_sys_20f34f869c9b2365___features__gen_Blob__Blob_______true_(arg0, arg1, arg2) {
        wasm.wasm_bindgen_ded3c351585bc36f___convert__closures_____invoke___core_d4df5c613a910566___option__Option_web_sys_20f34f869c9b2365___features__gen_Blob__Blob_______true_(arg0, arg1, isLikeNone(arg2) ? 0 : addToExternrefTable0(arg2));
    }


    const __wbindgen_enum_PremultiplyAlpha = ["none", "premultiply", "default"];


    const __wbindgen_enum_ResizeObserverBoxOptions = ["border-box", "content-box", "device-pixel-content-box"];


    const __wbindgen_enum_SupportedType = ["text/html", "text/xml", "application/xml", "application/xhtml+xml", "image/svg+xml"];


    const __wbindgen_enum_VisibilityState = ["hidden", "visible"];


    const __wbindgen_enum_XmlHttpRequestResponseType = ["", "arraybuffer", "blob", "document", "json", "text"];

    function addToExternrefTable0(obj) {
        const idx = wasm.__externref_table_alloc();
        wasm.__wbindgen_externrefs.set(idx, obj);
        return idx;
    }

    const CLOSURE_DTORS = (typeof FinalizationRegistry === 'undefined')
        ? { register: () => {}, unregister: () => {} }
        : new FinalizationRegistry(state => wasm.__wbindgen_destroy_closure(state.a, state.b));

    function debugString(val) {
        switch (typeof val) {
            // primitive types
            case 'number':
            case 'boolean':
            case 'undefined':
            return `${val}`;
            case 'string':
            return JSON.stringify(val);
            case 'bigint':
            return `${val}n`;
            case 'symbol':
            return val.description !== undefined
                ? `Symbol(${val.description})`
                : 'Symbol';
            case 'function':
            return typeof val.name === 'string' && val.name !== ''
                ? `Function(${val.name})`
                : 'Function';
            case 'object': {
                if (val === null) {
                    return 'null';
                }
                // objects
                if (Array.isArray(val)) {
                    return '[' + Array.from(val, debugString).join(', ') + ']';
                }
                // errors
                if (val instanceof Error) {
                    return `${val.name}: ${val.message}\n${val.stack}`;
                }

                const toStringOutput = toString.call(val);
                // Test for built-in
                const className = /\[object ([^\]]+)\]/.exec(toStringOutput)?.[1];

                // Failed to match the standard '[object ClassName]'
                if (className === undefined) {
                    return toStringOutput;
                }
                if (className === 'Object') {
                    // we're a user defined class or Object
                    // JSON.stringify avoids problems with cycles, and is generally much
                    // easier than looping through ownProperties of `val`.
                    try {
                        return 'Object(' + JSON.stringify(val) + ')';
                    } catch (_) {
                        return 'Object';
                    }
                }
                // TODO we could test for more things here, like `Set`s and `Map`s.
                return className;
            }
            // Per MDN: 'This list of values is exhaustive.'
            // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/typeof#description
        }
    }

    function getArrayF32FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
    }

    function getArrayI16FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getInt16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
    }

    function getArrayI32FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getInt32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
    }

    function getArrayI8FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getInt8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
    }

    function getArrayU16FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getUint16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
    }

    function getArrayU32FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
    }

    function getArrayU8FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
    }

    function getCachedStringFromWasm0(ptr, len) {
        if (ptr === 0) {
            return getFromExternrefTable0(len);
        } else {
            return getStringFromWasm0(ptr, len);
        }
    }

    let cachedDataViewMemory0 = null;
    function getDataViewMemory0() {
        if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer !== wasm.memory.buffer) {
            cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
        }
        return cachedDataViewMemory0;
    }

    let cachedFloat32ArrayMemory0 = null;
    function getFloat32ArrayMemory0() {
        if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.buffer !== wasm.memory.buffer) {
            cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
        }
        return cachedFloat32ArrayMemory0;
    }

    function getFromExternrefTable0(idx) { return wasm.__wbindgen_externrefs.get(idx); }

    let cachedInt16ArrayMemory0 = null;
    function getInt16ArrayMemory0() {
        if (cachedInt16ArrayMemory0 === null || cachedInt16ArrayMemory0.buffer !== wasm.memory.buffer) {
            cachedInt16ArrayMemory0 = new Int16Array(wasm.memory.buffer);
        }
        return cachedInt16ArrayMemory0;
    }

    let cachedInt32ArrayMemory0 = null;
    function getInt32ArrayMemory0() {
        if (cachedInt32ArrayMemory0 === null || cachedInt32ArrayMemory0.buffer !== wasm.memory.buffer) {
            cachedInt32ArrayMemory0 = new Int32Array(wasm.memory.buffer);
        }
        return cachedInt32ArrayMemory0;
    }

    let cachedInt8ArrayMemory0 = null;
    function getInt8ArrayMemory0() {
        if (cachedInt8ArrayMemory0 === null || cachedInt8ArrayMemory0.buffer !== wasm.memory.buffer) {
            cachedInt8ArrayMemory0 = new Int8Array(wasm.memory.buffer);
        }
        return cachedInt8ArrayMemory0;
    }

    function getStringFromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
    }

    let cachedUint16ArrayMemory0 = null;
    function getUint16ArrayMemory0() {
        if (cachedUint16ArrayMemory0 === null || cachedUint16ArrayMemory0.buffer !== wasm.memory.buffer) {
            cachedUint16ArrayMemory0 = new Uint16Array(wasm.memory.buffer);
        }
        return cachedUint16ArrayMemory0;
    }

    let cachedUint32ArrayMemory0 = null;
    function getUint32ArrayMemory0() {
        if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.buffer !== wasm.memory.buffer) {
            cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
        }
        return cachedUint32ArrayMemory0;
    }

    let cachedUint8ArrayMemory0 = null;
    function getUint8ArrayMemory0() {
        if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.buffer !== wasm.memory.buffer) {
            cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
        }
        return cachedUint8ArrayMemory0;
    }

    function handleError(f, args) {
        try {
            return f.apply(this, args);
        } catch (e) {
            const idx = addToExternrefTable0(e);
            wasm.__wbindgen_exn_store(idx);
        }
    }

    function isLikeNone(x) {
        return x === undefined || x === null;
    }

    function makeClosure(arg0, arg1, f) {
        const state = { a: arg0, b: arg1, cnt: 1 };
        const real = (...args) => {

            // First up with a closure we increment the internal reference
            // count. This ensures that the Rust closure environment won't
            // be deallocated while we're invoking it.
            state.cnt++;
            try {
                return f(state.a, state.b, ...args);
            } finally {
                real._wbg_cb_unref();
            }
        };
        real._wbg_cb_unref = () => {
            if (--state.cnt === 0) {
                wasm.__wbindgen_destroy_closure(state.a, state.b);
                state.a = 0;
                CLOSURE_DTORS.unregister(state);
            }
        };
        CLOSURE_DTORS.register(real, state, state);
        return real;
    }

    function makeMutClosure(arg0, arg1, f) {
        const state = { a: arg0, b: arg1, cnt: 1 };
        const real = (...args) => {

            // First up with a closure we increment the internal reference
            // count. This ensures that the Rust closure environment won't
            // be deallocated while we're invoking it.
            state.cnt++;
            const a = state.a;
            state.a = 0;
            try {
                return f(a, state.b, ...args);
            } finally {
                state.a = a;
                real._wbg_cb_unref();
            }
        };
        real._wbg_cb_unref = () => {
            if (--state.cnt === 0) {
                wasm.__wbindgen_destroy_closure(state.a, state.b);
                state.a = 0;
                CLOSURE_DTORS.unregister(state);
            }
        };
        CLOSURE_DTORS.register(real, state, state);
        return real;
    }

    function passArray8ToWasm0(arg, malloc) {
        const ptr = malloc(arg.length * 1, 1) >>> 0;
        getUint8ArrayMemory0().set(arg, ptr / 1);
        WASM_VECTOR_LEN = arg.length;
        return ptr;
    }

    function passArrayJsValueToWasm0(array, malloc) {
        const ptr = malloc(array.length * 4, 4) >>> 0;
        for (let i = 0; i < array.length; i++) {
            const add = addToExternrefTable0(array[i]);
            getDataViewMemory0().setUint32(ptr + 4 * i, add, true);
        }
        WASM_VECTOR_LEN = array.length;
        return ptr;
    }

    function passStringToWasm0(arg, malloc, realloc) {
        if (realloc === undefined) {
            const buf = cachedTextEncoder.encode(arg);
            const ptr = malloc(buf.length, 1) >>> 0;
            getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
            WASM_VECTOR_LEN = buf.length;
            return ptr;
        }

        let len = arg.length;
        let ptr = malloc(len, 1) >>> 0;

        const mem = getUint8ArrayMemory0();

        let offset = 0;

        for (; offset < len; offset++) {
            const code = arg.charCodeAt(offset);
            if (code > 0x7F) break;
            mem[ptr + offset] = code;
        }
        if (offset !== len) {
            if (offset !== 0) {
                arg = arg.slice(offset);
            }
            ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
            const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
            const ret = cachedTextEncoder.encodeInto(arg, view);

            offset += ret.written;
            ptr = realloc(ptr, len, offset, 1) >>> 0;
        }

        WASM_VECTOR_LEN = offset;
        return ptr;
    }

    function takeFromExternrefTable0(idx) {
        const value = wasm.__wbindgen_externrefs.get(idx);
        wasm.__externref_table_dealloc(idx);
        return value;
    }

    let cachedTextDecoder = (typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { ignoreBOM: true }) : undefined);
    if (cachedTextDecoder) cachedTextDecoder.decode();

    function decodeText(bytes) {
        return cachedTextDecoder.decode(bytes.slice());
    }

    const cachedTextEncoder = (typeof TextEncoder !== 'undefined' ? new TextEncoder() : undefined);

    if (cachedTextEncoder) {
        cachedTextEncoder.encodeInto = function (arg, view) {
            const buf = cachedTextEncoder.encode(arg);
            view.set(buf);
            return {
                read: arg.length,
                written: buf.length
            };
        };
    }

    let WASM_VECTOR_LEN = 0;

    let wasmModule, wasmInstance, wasm;
    function __wbg_finalize_init(instance, module, thread_stack_size) {
        wasmInstance = instance;
        wasm = instance.exports;
        wasmModule = module;
        cachedDataViewMemory0 = null;
        cachedFloat32ArrayMemory0 = null;
        cachedInt16ArrayMemory0 = null;
        cachedInt32ArrayMemory0 = null;
        cachedInt8ArrayMemory0 = null;
        cachedUint16ArrayMemory0 = null;
        cachedUint32ArrayMemory0 = null;
        cachedUint8ArrayMemory0 = null;
        if (typeof thread_stack_size !== 'undefined' && (typeof thread_stack_size !== 'number' || thread_stack_size === 0 || thread_stack_size % 65536 !== 0)) {
            throw new Error('invalid stack size');
        }

        wasm.__wbindgen_start(thread_stack_size);
        return wasm;
    }

    async function __wbg_load(module, imports) {
        if (typeof Response === 'function' && module instanceof Response) {
            if (!module.ok) {
                throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
            }

            if (typeof WebAssembly.instantiateStreaming === 'function') {
                try {
                    return await WebAssembly.instantiateStreaming(module, imports);
                } catch (e) {
                    const validResponse = expectedResponseType(module.type);

                    if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                        console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                    } else { throw e; }
                }
            }

            const bytes = await module.arrayBuffer();
            return await WebAssembly.instantiate(bytes, imports);
        } else {
            const instance = await WebAssembly.instantiate(module, imports);

            if (instance instanceof WebAssembly.Instance) {
                return { instance, module };
            } else {
                return instance;
            }
        }

        function expectedResponseType(type) {
            switch (type) {
                case 'basic': case 'cors': case 'default': return true;
            }
            return false;
        }
    }

    function initSync(module, memory) {
        if (wasm !== undefined) return wasm;

        let thread_stack_size
        if (module !== undefined) {
            if (Object.getPrototypeOf(module) === Object.prototype) {
                ({module, memory, thread_stack_size} = module)
            } else {
                console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
            }
        }

        const imports = __wbg_get_imports(memory);
        if (!(module instanceof WebAssembly.Module)) {
            module = new WebAssembly.Module(module);
        }
        const instance = new WebAssembly.Instance(module, imports);
        return __wbg_finalize_init(instance, module, thread_stack_size);
    }

    let __wbg_init_promise;
    async function __wbg_init(module_or_path, memory) {
        if (wasm !== undefined) return wasm;
        if (__wbg_init_promise === undefined) {
            __wbg_init_promise = __wbg_init_once(module_or_path, memory);
            __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
        }
        return __wbg_init_promise;
    }

    async function __wbg_init_once(module_or_path, memory) {
        let thread_stack_size
        if (module_or_path !== undefined) {
            if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
                ({module_or_path, memory, thread_stack_size} = module_or_path)
            } else {
                console.warn('using deprecated parameters for the initialization function; pass a single object instead')
            }
        }

        if (module_or_path === undefined && script_src !== undefined) {
            module_or_path = script_src.replace(/\.js$/, "_bg.wasm");
        }
        const imports = __wbg_get_imports(memory);

        if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
            module_or_path = fetch(module_or_path);
        }

        const { instance, module } = await __wbg_load(await module_or_path, imports);

        return __wbg_finalize_init(instance, module, thread_stack_size);
    }

    return Object.assign(__wbg_init, { initSync }, exports);
})({ __proto__: null });
