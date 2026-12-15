"""Driver bridge adapted from TapLoom, ShadeRelay and ViaRescue (MIT, copyright 2026 wangjiajie265-svg).
Optional NVRTC backend, using only the CUDA driver and NumPy."""
from contextlib import ExitStack
import ctypes as ct
from importlib.metadata import distribution, PackageNotFoundError
import os
from pathlib import Path

import numpy as np


def _check(code, operation):
    if code:
        raise RuntimeError(f"{operation} failed (code {code})")


def _nvrtc():
    override = os.environ.get("ARCWITNESS_NVRTC")
    if override:
        return Path(override).resolve(strict=True)
    try:
        package = distribution("nvidia-cuda-nvrtc-cu12")
        for file in package.files or []:
            if (file.name == "libnvrtc.so.12" or
                    file.name.startswith("nvrtc64_") and file.name.endswith(".dll")
                    and ".alt." not in file.name):
                return Path(package.locate_file(file)).resolve()
    except PackageNotFoundError:
        pass
    raise RuntimeError("Install nvidia-cuda-nvrtc-cu12 or set ARCWITNESS_NVRTC")


def _compile():
    path = _nvrtc()
    with ExitStack() as stack:
        if os.name == "nt":
            stack.enter_context(os.add_dll_directory(str(path.parent)))
            # Preload the matching builtins so NVRTC can find them by basename.
            builtins = next(path.parent.glob("nvrtc-builtins64_*.dll"), None)
            if builtins:
                stack.callback(lambda lib: None, ct.CDLL(str(builtins)))
        lib = ct.CDLL(str(path))
        program = ct.c_void_p()
        code = Path(__file__).with_name("witness.cu").read_bytes()
        _check(lib.nvrtcCreateProgram(ct.byref(program), code, b"witness.cu", 0, None, None),
               "nvrtcCreateProgram")
        stack.callback(lib.nvrtcDestroyProgram, ct.byref(program))
        flags = (ct.c_char_p * 1)(b"--gpu-architecture=compute_75")
        size = ct.c_size_t()
        if lib.nvrtcCompileProgram(program, len(flags), flags):
            lib.nvrtcGetProgramLogSize(program, ct.byref(size))
            log = ct.create_string_buffer(size.value)
            lib.nvrtcGetProgramLog(program, log)
            raise RuntimeError(log.value.decode(errors="replace"))
        _check(lib.nvrtcGetPTXSize(program, ct.byref(size)), "nvrtcGetPTXSize")
        ptx = ct.create_string_buffer(size.value)
        _check(lib.nvrtcGetPTX(program, ptx), "nvrtcGetPTX")
        return ptx


class GPU:
    name = "cuda"

    def __init__(self):
        driver = ct.CDLL("nvcuda.dll" if os.name == "nt" else "libcuda.so.1")
        self.driver = driver
        _check(driver.cuInit(0), "cuInit")
        context = ct.c_void_p()
        device = ct.c_int()
        _check(driver.cuDeviceGet(ct.byref(device), 0), "cuDeviceGet")
        name = ct.create_string_buffer(128)
        _check(driver.cuDeviceGetName(name, len(name), device), "cuDeviceGetName")
        self.device = name.value.decode()
        self.stack = ExitStack()
        with ExitStack() as stack:
            _check(driver.cuCtxGetCurrent(ct.byref(context)), "cuCtxGetCurrent")
            old = ct.c_void_p(context.value)
            _check(driver.cuDevicePrimaryCtxRetain(ct.byref(context), device), "retain context")
            stack.callback(driver.cuDevicePrimaryCtxRelease_v2, device)
            _check(driver.cuCtxSetCurrent(context), "set context")
            stack.callback(driver.cuCtxSetCurrent, old)
            module = ct.c_void_p()
            _check(driver.cuModuleLoadData(ct.byref(module), _compile()), "load PTX")
            stack.callback(driver.cuModuleUnload, module)
            self.fn = ct.c_void_p()
            _check(driver.cuModuleGetFunction(ct.byref(self.fn), module, b"angular_check"), "get kernel")
            self.stack = stack.pop_all()

    def close(self):
        self.stack.close()

    def evaluate(self, scenes):
        """Each lane checks a diameter against one set of eight points."""
        driver = self.driver
        assert scenes.dtype == np.float64 and scenes.shape[1] == 17
        output = np.zeros(len(scenes)*581, dtype=np.int32)
        config = np.array([len(output)], dtype=np.int32)
        with ExitStack() as stack:
            args = []
            for array in (scenes,config,output):
                if not array.flags.c_contiguous:
                    raise ValueError("Unexpected CUDA data layout")
                addr = ct.c_uint64()
                size = ct.c_size_t(array.nbytes)
                _check(driver.cuMemAlloc_v2(ct.byref(addr), size), "allocate")
                stack.callback(driver.cuMemFree_v2, addr)
                if array is not output:
                    _check(driver.cuMemcpyHtoD_v2(addr, ct.c_void_p(array.ctypes.data), size), "HtoD")
                args.append(addr)
            pointers = (ct.c_void_p*len(args))(*(ct.addressof(a) for a in args))
            _check(driver.cuLaunchKernel(self.fn, (len(output)+127)//128, 1, 1, 128, 1, 1, 0,
                                         None, pointers, None), "angular_check")
            _check(driver.cuMemcpyDtoH_v2(ct.c_void_p(output.ctypes.data), args[-1],
                                          ct.c_size_t(output.nbytes)), "DtoH")
        return output
