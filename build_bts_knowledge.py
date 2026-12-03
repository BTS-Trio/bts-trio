from server.knowledge import build_index

if __name__ == '__main__':
    result = build_index()
    print('Indexed documents:',result['document_count'],'| sources:',result['source_counts'])
