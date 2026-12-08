import { ZodTypeAny } from "zod/v3";
import type { Request,Response, NextFunction } from "express";


export function validateMiddleware(schema: ZodTypeAny) {
  return (req : Request, res : Response, next : NextFunction ):void =>{
     const result = schema.safeParse({
      body: req.body,
      query: req.query,
      params: req.params,
    });
    if(!result.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: result.error.flatten().fieldErrors,
      })
      return;
    };

    next();
  }
}