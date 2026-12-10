package com.teamflow.planning.exception;

public class OperationInProgressException extends RuntimeException {
    public OperationInProgressException(String message) { super(message); }
}
